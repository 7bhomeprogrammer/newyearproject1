import { mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createNeonDatabase } from "./database-neon.js";

export function createSqliteDatabase(filePath = path.resolve("data/class-tree.sqlite")) {
  mkdirSync(path.dirname(filePath), { recursive: true });
  const db = new DatabaseSync(filePath);
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      user_id TEXT PRIMARY KEY,
      username TEXT,
      first_name TEXT NOT NULL DEFAULT '',
      last_name TEXT NOT NULL DEFAULT '',
      joined_at INTEGER NOT NULL,
      deadline_at INTEGER NOT NULL DEFAULT 0,
      blocked INTEGER NOT NULL DEFAULT 0,
      points INTEGER NOT NULL DEFAULT 20,
      registered INTEGER NOT NULL DEFAULT 0,
      activity_day TEXT,
      activity_ms_today INTEGER NOT NULL DEFAULT 0,
      activity_remainder_ms INTEGER NOT NULL DEFAULT 0,
      activity_last_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS ornaments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      x REAL NOT NULL,
      y REAL NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS complaints (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL REFERENCES users(user_id),
      message TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      resolved_at INTEGER,
      resolved_by TEXT
    );
    CREATE TABLE IF NOT EXISTS pending_actions (
      user_id TEXT PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
      action TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS tree_likes (
      from_user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
      to_user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (from_user_id, to_user_id)
    );
    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
      message TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS promo_codes (
      code TEXT PRIMARY KEY,
      points INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS promo_redemptions (
      code TEXT NOT NULL,
      user_id TEXT NOT NULL,
      redeemed_at INTEGER NOT NULL,
      PRIMARY KEY (code, user_id)
    );
    CREATE TABLE IF NOT EXISTS compensations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id TEXT NOT NULL REFERENCES users(user_id),
      admin_user_id TEXT NOT NULL,
      request_id TEXT NOT NULL UNIQUE,
      amount INTEGER NOT NULL CHECK (amount > 0),
      reason TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS certificate_deliveries (
      event_id TEXT NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(user_id),
      status TEXT NOT NULL CHECK (status IN ('sent', 'failed')),
      error TEXT,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (event_id, user_id)
    );
    INSERT OR IGNORE INTO settings (key, value) VALUES ('registration_open', '1');
  `);

  const existingColumns = new Set(db.prepare("PRAGMA table_info(users)").all().map((column) => column.name));
  const migrations = [
    ["registered", "INTEGER NOT NULL DEFAULT 0"],
    ["activity_day", "TEXT"],
    ["activity_ms_today", "INTEGER NOT NULL DEFAULT 0"],
    ["activity_remainder_ms", "INTEGER NOT NULL DEFAULT 0"],
    ["activity_last_at", "INTEGER"],
    ["garland_mode", "TEXT NOT NULL DEFAULT 'warm'"],
    ["daily_bonus_at", "INTEGER NOT NULL DEFAULT 0"],
    ["notified_24h", "INTEGER NOT NULL DEFAULT 0"],
    ["notified_1h", "INTEGER NOT NULL DEFAULT 0"],
    ["referred_by", "TEXT"],
    ["referral_rewarded", "INTEGER NOT NULL DEFAULT 0"],
    ["unlocked_items", "TEXT NOT NULL DEFAULT '[]'"],
    ["active_frame", "TEXT"]
  ];
  for (const [name, definition] of migrations) {
    if (!existingColumns.has(name)) db.exec(`ALTER TABLE users ADD COLUMN ${name} ${definition}`);
  }
  db.exec("UPDATE users SET first_name = '', last_name = '' WHERE registered = 0");

  const findUser = db.prepare("SELECT * FROM users WHERE user_id = ?");
  const userOrnaments = db.prepare(`
    SELECT id, kind, x, y, created_at FROM ornaments WHERE user_id = ? ORDER BY id
  `);

  return {
    close() {
      db.close();
    },
    setGarlandMode(userId, mode) {
      db.prepare("UPDATE users SET garland_mode = ? WHERE user_id = ?").run(mode, String(userId));
    },
    getTreeLikesCount(toUserId) {
      return db.prepare("SELECT COUNT(*) AS cnt FROM tree_likes WHERE to_user_id = ?").get(String(toUserId)).cnt;
    },
    hasLikedTree(fromUserId, toUserId) {
      return Boolean(db.prepare("SELECT 1 FROM tree_likes WHERE from_user_id = ? AND to_user_id = ?").get(String(fromUserId), String(toUserId)));
    },
    likeTree(fromUserId, toUserId, now) {
      const from = String(fromUserId);
      const to = String(toUserId);
      const result = db.prepare(`
        INSERT OR IGNORE INTO tree_likes (from_user_id, to_user_id, created_at)
        VALUES (?, ?, ?)
      `).run(from, to, now);
      if (result.changes > 0) {
        db.prepare("UPDATE users SET points = points + 1 WHERE user_id = ?").run(to);
      }
      const likesCount = db.prepare("SELECT COUNT(*) AS cnt FROM tree_likes WHERE to_user_id = ?").get(to).cnt;
      return { liked: result.changes > 0, likesCount };
    },
    getUser(userId) {
      return findUser.get(String(userId)) || null;
    },
    addReview(userId, message, now) {
      db.prepare("INSERT INTO reviews (user_id, message, created_at) VALUES (?, ?, ?)").run(String(userId), String(message), now);
    },
    createPromo(code, points, expiresAt) {
      const clean = String(code).trim().toUpperCase();
      db.prepare("INSERT OR REPLACE INTO promo_codes (code, points, expires_at) VALUES (?, ?, ?)").run(clean, Number(points), expiresAt);
      return { code: clean, points: Number(points), expiresAt };
    },
    createPromoIfAbsent(code, points, expiresAt) {
      const clean = String(code).trim().toUpperCase();
      const result = db.prepare("INSERT OR IGNORE INTO promo_codes (code, points, expires_at) VALUES (?, ?, ?)").run(clean, Number(points), expiresAt);
      return result.changes ? { code: clean, points: Number(points), expiresAt } : null;
    },
    redeemPromo(userId, code, now) {
      const id = String(userId);
      const clean = String(code).trim().toUpperCase();
      const promo = db.prepare("SELECT * FROM promo_codes WHERE code = ?").get(clean);
      if (!promo) return { ok: false, error: "NOT_FOUND", message: "Промокод не найден." };
      if (now > promo.expires_at) return { ok: false, error: "EXPIRED", message: "Срок действия промокода истёк." };
      const used = db.prepare("SELECT 1 FROM promo_redemptions WHERE code = ? AND user_id = ?").get(clean, id);
      if (used) return { ok: false, error: "ALREADY_USED", message: "Ты уже использовал этот промокод." };
      db.prepare("INSERT INTO promo_redemptions (code, user_id, redeemed_at) VALUES (?, ?, ?)").run(clean, id, now);
      db.prepare("UPDATE users SET points = points + ? WHERE user_id = ?").run(promo.points, id);
      const updated = findUser.get(id);
      return { ok: true, added: promo.points, points: updated.points };
    },
    listReviews(limit = 15) {
      return db.prepare(`
        SELECT r.id, r.user_id, r.message, r.created_at, u.username, u.first_name, u.last_name
        FROM reviews r
        LEFT JOIN users u ON u.user_id = r.user_id
        ORDER BY r.id DESC
        LIMIT ?
      `).all(limit);
    },
    addPoints(userId, amount) {
      db.prepare("UPDATE users SET points = points + ? WHERE user_id = ?").run(Number(amount), String(userId));
      return findUser.get(String(userId));
    },
    grantCompensation({ userId, adminUserId, requestId, amount, reason, createdAt }) {
      if (!Number.isSafeInteger(amount) || amount <= 0) throw new RangeError("Compensation amount must be a positive safe integer");
      if (!String(requestId) || !String(reason).trim() || String(reason).length > 500) {
        throw new TypeError("Compensation request ID and a reason of at most 500 characters are required");
      }
      db.exec("BEGIN IMMEDIATE");
      try {
        const user = findUser.get(String(userId));
        if (!user || String(userId) === String(adminUserId)) {
          db.exec("ROLLBACK");
          return null;
        }
        const existing = db.prepare("SELECT id FROM compensations WHERE request_id = ?").get(String(requestId));
        if (existing) {
          db.exec("ROLLBACK");
          return {
            compensationId: existing.id,
            userId: String(userId),
            amount,
            reason: String(reason),
            createdAt,
            points: user.points,
            duplicate: true
          };
        }
        if (user.points + amount > 2147483647) throw new RangeError("Compensation exceeds the points limit");
        db.prepare("UPDATE users SET points = points + ? WHERE user_id = ?").run(amount, String(userId));
        const inserted = db.prepare(`
          INSERT INTO compensations (user_id, admin_user_id, request_id, amount, reason, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(String(userId), String(adminUserId), String(requestId), amount, String(reason), createdAt);
        const updated = findUser.get(String(userId));
        db.exec("COMMIT");
        return {
          compensationId: Number(inserted.lastInsertRowid),
          userId: String(userId),
          amount,
          reason: String(reason),
          createdAt,
          points: updated.points,
          duplicate: false
        };
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    listCertificateDeliveries(eventId) {
      return db.prepare("SELECT user_id, status FROM certificate_deliveries WHERE event_id = ?").all(String(eventId));
    },
    setCertificateDelivery(eventId, userId, status, error, updatedAt) {
      db.prepare(`
        INSERT INTO certificate_deliveries (event_id, user_id, status, error, updated_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (event_id, user_id) DO UPDATE SET
          status = excluded.status, error = excluded.error, updated_at = excluded.updated_at
      `).run(String(eventId), String(userId), status, error || null, updatedAt);
    },
    buyShopItem(userId, itemId, cost, isFrame = false) {
      const id = String(userId);
      const user = findUser.get(id);
      if (!user || !user.registered || user.blocked) return { ok: false, error: "NOT_ALLOWED" };
      const unlocked = JSON.parse(user.unlocked_items || "[]");
      if (unlocked.includes(itemId)) return { ok: false, error: "ALREADY_OWNED" };
      if (user.points < cost) return { ok: false, error: "NOT_ENOUGH_POINTS" };
      unlocked.push(itemId);
      if (isFrame) {
        db.prepare("UPDATE users SET points = points - ?, unlocked_items = ?, active_frame = ? WHERE user_id = ?")
          .run(cost, JSON.stringify(unlocked), itemId, id);
      } else {
        db.prepare("UPDATE users SET points = points - ?, unlocked_items = ? WHERE user_id = ?")
          .run(cost, JSON.stringify(unlocked), id);
      }
      return { ok: true, user: findUser.get(id), unlocked };
    },
    setActiveFrame(userId, frameId) {
      const id = String(userId);
      const user = findUser.get(id);
      if (!user) return null;
      const unlocked = JSON.parse(user.unlocked_items || "[]");
      if (frameId && !unlocked.includes(frameId)) return null;
      db.prepare("UPDATE users SET active_frame = ? WHERE user_id = ?").run(frameId || null, id);
      return findUser.get(id);
    },
    claimDailyBonus(userId, now, amount = 5) {
      const id = String(userId);
      const user = findUser.get(id);
      if (!user || !user.registered || user.blocked) {
        return { claimed: false, points: user ? user.points : 0, nextBonusAt: 0 };
      }
      const cooldownMs = 24 * 60 * 60 * 1000;
      const last = user.daily_bonus_at || 0;
      if (now - last < cooldownMs) {
        return { claimed: false, points: user.points, nextBonusAt: last + cooldownMs };
      }
      db.prepare("UPDATE users SET daily_bonus_at = ?, points = points + ? WHERE user_id = ?").run(now, Number(amount), id);
      const updated = findUser.get(id);
      return { claimed: true, prize: Number(amount), points: updated.points, nextBonusAt: now + cooldownMs };
    },
    setReferrer(userId, referrerId) {
      const id = String(userId);
      const refId = String(referrerId);
      if (id === refId) return false;
      const result = db.prepare(`
        UPDATE users SET referred_by = ?
        WHERE user_id = ? AND registered = 0 AND referred_by IS NULL
          AND EXISTS (
            SELECT 1 FROM users referrer
            WHERE referrer.user_id = ? AND referrer.registered = 1 AND referrer.blocked = 0
          )
      `).run(refId, id, refId);
      return result.changes > 0;
    },
    rewardReferrerIfNeeded(userId) {
      const id = String(userId);
      db.exec("BEGIN IMMEDIATE");
      try {
        const user = findUser.get(id);
        const referrer = user?.referred_by ? findUser.get(user.referred_by) : null;
        if (!user || !user.registered || user.blocked || !referrer
          || !referrer.registered || referrer.blocked || user.referral_rewarded) {
          db.exec("COMMIT");
          return null;
        }
        const reward = db.prepare("UPDATE users SET points = points + 10 WHERE user_id = ?").run(user.referred_by);
        if (!reward.changes) {
          db.exec("ROLLBACK");
          return null;
        }
        db.prepare("UPDATE users SET referral_rewarded = 1 WHERE user_id = ?").run(id);
        db.exec("COMMIT");
        return user.referred_by;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    getUsersForDeadlineNotification(now) {
      const oneHour = 60 * 60 * 1000;
      const twentyFourHours = 24 * oneHour;
      return db.prepare(`
        SELECT user_id, deadline_at, notified_24h, notified_1h
        FROM users
        WHERE registered = 1 AND blocked = 0 AND deadline_at > ?
          AND (
            (deadline_at - ? <= ? AND notified_24h = 0)
            OR (deadline_at - ? <= ? AND notified_1h = 0)
          )
      `).all(now, now, twentyFourHours, now, oneHour);
    },
    markDeadlineNotified(userId, type) {
      const col = type === "1h" ? "notified_1h" : "notified_24h";
      db.prepare(`UPDATE users SET ${col} = 1 WHERE user_id = ?`).run(String(userId));
    },
    getAllActiveUserIds() {
      return db.prepare("SELECT user_id FROM users WHERE blocked = 0").all().map((r) => r.user_id);
    },
    getOrCreateUser(profile, now) {
      const userId = String(profile.id);
      db.prepare(`
        INSERT OR IGNORE INTO users (user_id, username, joined_at, points)
        VALUES (?, ?, ?, 20)
      `).run(userId, profile.username || null, now);
      db.prepare("UPDATE users SET username = ? WHERE user_id = ?")
        .run(profile.username || null, userId);
      return findUser.get(userId);
    },
    registerUser(userId, firstName, lastName, now, durationMs) {
      const current = findUser.get(String(userId));
      if (!current || current.registered) return current || null;
      db.prepare(`
        UPDATE users
        SET first_name = ?, last_name = ?, registered = 1, joined_at = ?, deadline_at = ?,
            points = 20, activity_day = NULL, activity_ms_today = 0,
            activity_remainder_ms = 0, activity_last_at = NULL
        WHERE user_id = ?
      `).run(firstName, lastName, now, now + durationMs, String(userId));
      return findUser.get(String(userId));
    },
    getOrnaments(userId) {
      return userOrnaments.all(String(userId));
    },
    addOrnament({ userId, kind, x, y, createdAt, limit }) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const row = db.prepare("SELECT COUNT(*) AS count FROM ornaments WHERE user_id = ?").get(String(userId));
        if (row.count >= limit) {
          db.exec("ROLLBACK");
          return null;
        }
        const result = db.prepare(`
          INSERT INTO ornaments (user_id, kind, x, y, created_at) VALUES (?, ?, ?, ?, ?)
        `).run(String(userId), kind, x, y, createdAt);
        db.prepare("UPDATE users SET points = points + 1 WHERE user_id = ?").run(String(userId));
        db.exec("COMMIT");
        return db.prepare("SELECT id, kind, x, y, created_at FROM ornaments WHERE id = ?").get(result.lastInsertRowid);
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    removeOrnament(userId, ornamentId) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const result = db.prepare("DELETE FROM ornaments WHERE id = ? AND user_id = ?")
          .run(Number(ornamentId), String(userId));
        if (!result.changes) {
          db.exec("ROLLBACK");
          return false;
        }
        db.prepare("UPDATE users SET points = points - 1 WHERE user_id = ?").run(String(userId));
        db.exec("COMMIT");
        return true;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    recordActivity(userId, now, capMs, intervalMs) {
      const user = findUser.get(String(userId));
      if (!user?.registered) return null;

      const today = new Date(now).toISOString().slice(0, 10);
      if (user.activity_day !== today || !user.activity_last_at) {
        const activeMsToday = user.activity_day === today ? user.activity_ms_today : 0;
        const remainderMs = user.activity_day === today ? user.activity_remainder_ms : 0;
        db.prepare(`
          UPDATE users SET activity_day = ?, activity_ms_today = ?,
            activity_remainder_ms = ?, activity_last_at = ? WHERE user_id = ?
        `).run(today, activeMsToday, remainderMs, now, String(userId));
        return {
          points: user.points,
          activityMsToday: activeMsToday,
          activityPointsToday: Math.floor((activeMsToday - remainderMs) / intervalMs),
          awarded: 0
        };
      }

      const delta = now - user.activity_last_at;
      let activeMsToday = user.activity_ms_today;
      let remainderMs = user.activity_remainder_ms;
      let awarded = 0;
      if (delta > 0 && delta <= 20000 && activeMsToday < capMs) {
        const creditedMs = Math.min(delta, capMs - activeMsToday);
        activeMsToday += creditedMs;
        const accumulatedMs = remainderMs + creditedMs;
        awarded = Math.floor(accumulatedMs / intervalMs);
        remainderMs = accumulatedMs % intervalMs;
      } else if (delta > 20000 || delta <= 0) {
        remainderMs = 0;
      }

      db.prepare(`
        UPDATE users SET activity_ms_today = ?, activity_remainder_ms = ?,
          activity_last_at = ?, points = points + ? WHERE user_id = ?
      `).run(activeMsToday, remainderMs, now, awarded, String(userId));
      const updated = findUser.get(String(userId));
      return {
        points: updated.points,
        activityMsToday: activeMsToday,
        activityPointsToday: Math.floor((activeMsToday - remainderMs) / intervalMs),
        awarded
      };
    },
    endActivity(userId) {
      db.prepare("UPDATE users SET activity_last_at = NULL WHERE user_id = ?").run(String(userId));
    },
    setPendingAction(userId, action, now) {
      if (action) {
        db.prepare(`
          INSERT OR REPLACE INTO pending_actions (user_id, action, created_at) VALUES (?, ?, ?)
        `).run(String(userId), action, now);
      } else {
        db.prepare("DELETE FROM pending_actions WHERE user_id = ?").run(String(userId));
      }
    },
    getPendingAction(userId) {
      return db.prepare("SELECT action FROM pending_actions WHERE user_id = ?").get(String(userId))?.action || null;
    },
    addComplaint(userId, message, createdAt) {
      const result = db.prepare(`
        INSERT INTO complaints (user_id, message, created_at) VALUES (?, ?, ?)
      `).run(String(userId), message, createdAt);
      return db.prepare("SELECT id, user_id, message, created_at, status FROM complaints WHERE id = ?")
        .get(result.lastInsertRowid);
    },
    listOpenComplaints(limit, offset) {
      return db.prepare(`
        SELECT c.id, c.user_id, c.message, c.created_at, u.username, u.first_name, u.last_name
        FROM complaints c JOIN users u ON u.user_id = c.user_id
        WHERE c.status = 'open'
        ORDER BY c.created_at DESC, c.id DESC
        LIMIT ? OFFSET ?
      `).all(limit, offset);
    },
    countOpenComplaints() {
      return db.prepare("SELECT COUNT(*) AS count FROM complaints WHERE status = 'open'").get().count;
    },
    resolveComplaint(complaintId, resolvedAt, adminId) {
      const result = db.prepare(`
        UPDATE complaints SET status = 'resolved', resolved_at = ?, resolved_by = ?
        WHERE id = ? AND status = 'open'
      `).run(resolvedAt, String(adminId), Number(complaintId));
      return result.changes > 0;
    },
    setBlocked(userId, blocked) {
      db.prepare("UPDATE users SET blocked = ? WHERE user_id = ?").run(blocked ? 1 : 0, String(userId));
      return findUser.get(String(userId)) || null;
    },
    listUsers() {
      return db.prepare(`
        SELECT u.*, COUNT(o.id) AS ornament_count,
          (SELECT COUNT(*) FROM users invited
           WHERE invited.referred_by = u.user_id
             AND invited.registered = 1 AND invited.referral_rewarded = 1) AS referral_count
        FROM users u LEFT JOIN ornaments o ON o.user_id = u.user_id
        GROUP BY u.user_id
        ORDER BY u.points DESC, u.joined_at ASC, u.user_id ASC
      `).all();
    },
    getReferralCount(userId) {
      return db.prepare(`
        SELECT COUNT(*) AS count FROM users
        WHERE referred_by = ? AND registered = 1 AND referral_rewarded = 1
      `).get(String(userId)).count;
    },
    isRegistrationOpen() {
      return db.prepare("SELECT value FROM settings WHERE key = 'registration_open'").get()?.value === "1";
    },
    setRegistrationOpen(isOpen) {
      db.prepare("UPDATE settings SET value = ? WHERE key = 'registration_open'").run(isOpen ? "1" : "0");
    },
    setWinner(userId, selectedAt) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const existing = db.prepare("SELECT value FROM settings WHERE key = 'winner_user_id'").get()?.value;
        if (existing) {
          db.exec("ROLLBACK");
          return false;
        }
        db.prepare("INSERT INTO settings (key, value) VALUES ('winner_user_id', ?)").run(String(userId));
        db.prepare("INSERT INTO settings (key, value) VALUES ('winner_selected_at', ?)").run(String(selectedAt));
        db.exec("COMMIT");
        return true;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    getWinner() {
      const userId = db.prepare("SELECT value FROM settings WHERE key = 'winner_user_id'").get()?.value;
      if (!userId) return null;
      const selectedAt = Number(db.prepare("SELECT value FROM settings WHERE key = 'winner_selected_at'").get()?.value);
      const user = findUser.get(userId);
      return user ? { userId, username: user.username, selectedAt } : null;
    }
  };
}

export function createDatabase(filePath = path.resolve("data/class-tree.sqlite")) {
  if (process.env.DATABASE_URL) return createNeonDatabase(process.env.DATABASE_URL);
  if (process.env.VERCEL) throw new Error("DATABASE_URL must be configured on Vercel");
  return createSqliteDatabase(filePath);
}
