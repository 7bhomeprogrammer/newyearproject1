import { Pool } from "@neondatabase/serverless";

const schema = `
  CREATE TABLE IF NOT EXISTS users (
    user_id TEXT PRIMARY KEY, username TEXT, first_name TEXT NOT NULL DEFAULT '',
    last_name TEXT NOT NULL DEFAULT '', joined_at DOUBLE PRECISION NOT NULL,
    deadline_at DOUBLE PRECISION NOT NULL DEFAULT 0, blocked INTEGER NOT NULL DEFAULT 0,
    points INTEGER NOT NULL DEFAULT 20, registered INTEGER NOT NULL DEFAULT 0,
    activity_day TEXT, activity_ms_today DOUBLE PRECISION NOT NULL DEFAULT 0,
    activity_remainder_ms DOUBLE PRECISION NOT NULL DEFAULT 0, activity_last_at DOUBLE PRECISION,
    garland_mode TEXT NOT NULL DEFAULT 'warm', daily_bonus_at DOUBLE PRECISION NOT NULL DEFAULT 0,
    notified_24h INTEGER NOT NULL DEFAULT 0, notified_1h INTEGER NOT NULL DEFAULT 0,
    referred_by TEXT, referral_rewarded INTEGER NOT NULL DEFAULT 0,
    unlocked_items TEXT NOT NULL DEFAULT '[]', active_frame TEXT
  );
  CREATE TABLE IF NOT EXISTS ornaments (
    id SERIAL PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    kind TEXT NOT NULL, x DOUBLE PRECISION NOT NULL, y DOUBLE PRECISION NOT NULL, created_at DOUBLE PRECISION NOT NULL
  );
  CREATE TABLE IF NOT EXISTS complaints (
    id SERIAL PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(user_id),
    message TEXT NOT NULL, created_at DOUBLE PRECISION NOT NULL, status TEXT NOT NULL DEFAULT 'open',
    resolved_at DOUBLE PRECISION, resolved_by TEXT
  );
  CREATE TABLE IF NOT EXISTS pending_actions (
    user_id TEXT PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
    action TEXT NOT NULL, created_at DOUBLE PRECISION NOT NULL
  );
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS tree_likes (
    from_user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    to_user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    created_at DOUBLE PRECISION NOT NULL, PRIMARY KEY (from_user_id, to_user_id)
  );
  CREATE TABLE IF NOT EXISTS reviews (
    id SERIAL PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    message TEXT NOT NULL, created_at DOUBLE PRECISION NOT NULL
  );
  CREATE TABLE IF NOT EXISTS promo_codes (code TEXT PRIMARY KEY, points INTEGER NOT NULL, expires_at DOUBLE PRECISION NOT NULL);
  CREATE TABLE IF NOT EXISTS promo_redemptions (
    code TEXT NOT NULL, user_id TEXT NOT NULL, redeemed_at DOUBLE PRECISION NOT NULL, PRIMARY KEY (code, user_id)
  );
  CREATE TABLE IF NOT EXISTS compensations (
    id SERIAL PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(user_id),
    admin_user_id TEXT NOT NULL, request_id TEXT NOT NULL UNIQUE, amount INTEGER NOT NULL CHECK (amount > 0),
    reason TEXT NOT NULL, created_at DOUBLE PRECISION NOT NULL
  );
  CREATE TABLE IF NOT EXISTS certificate_deliveries (
    event_id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(user_id),
    status TEXT NOT NULL CHECK (status IN ('sent', 'failed')), error TEXT,
    updated_at DOUBLE PRECISION NOT NULL, PRIMARY KEY (event_id, user_id)
  );
  INSERT INTO settings (key, value) VALUES ('registration_open', '1') ON CONFLICT (key) DO NOTHING;
`;

export async function createNeonDatabase(connectionString) {
  if (!connectionString) throw new Error("DATABASE_URL is required for the Neon database");
  const pool = new Pool({ connectionString, max: 4 });
  await pool.query(schema);
  const query = (text, values = []) => pool.query(text, values);
  const one = async (text, values = []) => (await query(text, values)).rows[0] || null;
  const many = async (text, values = []) => (await query(text, values)).rows;
  const transaction = async (work) => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await work(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  };

  return {
    close: () => pool.end(),
    setGarlandMode: async (id, mode) => query("UPDATE users SET garland_mode = $1 WHERE user_id = $2", [mode, String(id)]),
    getTreeLikesCount: async (id) => Number((await one("SELECT COUNT(*) AS cnt FROM tree_likes WHERE to_user_id = $1", [String(id)])).cnt),
    hasLikedTree: async (from, to) => Boolean(await one("SELECT 1 FROM tree_likes WHERE from_user_id = $1 AND to_user_id = $2", [String(from), String(to)])),
    likeTree: (from, to, now) => transaction(async (client) => {
      const result = await client.query(
        "INSERT INTO tree_likes (from_user_id, to_user_id, created_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
        [String(from), String(to), now]
      );
      if (result.rowCount) await client.query("UPDATE users SET points = points + 1 WHERE user_id = $1", [String(to)]);
      const count = await client.query("SELECT COUNT(*) AS cnt FROM tree_likes WHERE to_user_id = $1", [String(to)]);
      return { liked: result.rowCount > 0, likesCount: Number(count.rows[0].cnt) };
    }),
    getUser: (id) => one("SELECT * FROM users WHERE user_id = $1", [String(id)]),
    addReview: (id, message, now) => query("INSERT INTO reviews (user_id, message, created_at) VALUES ($1, $2, $3)", [String(id), String(message), now]),
    createPromo: async (code, points, expiresAt) => {
      const clean = String(code).trim().toUpperCase();
      await query("INSERT INTO promo_codes (code, points, expires_at) VALUES ($1, $2, $3) ON CONFLICT (code) DO UPDATE SET points = EXCLUDED.points, expires_at = EXCLUDED.expires_at", [clean, Number(points), expiresAt]);
      return { code: clean, points: Number(points), expiresAt };
    },
    createPromoIfAbsent: async (code, points, expiresAt) => {
      const clean = String(code).trim().toUpperCase();
      const result = await query(
        "INSERT INTO promo_codes (code, points, expires_at) VALUES ($1, $2, $3) ON CONFLICT (code) DO NOTHING",
        [clean, Number(points), expiresAt]
      );
      return result.rowCount ? { code: clean, points: Number(points), expiresAt } : null;
    },
    redeemPromo: (id, code, now) => transaction(async (client) => {
      const clean = String(code).trim().toUpperCase();
      const promo = (await client.query("SELECT * FROM promo_codes WHERE code = $1 FOR UPDATE", [clean])).rows[0];
      if (!promo) return { ok: false, error: "NOT_FOUND", message: "Промокод не найден." };
      if (now > Number(promo.expires_at)) return { ok: false, error: "EXPIRED", message: "Срок действия промокода истёк." };
      const redeemed = await client.query("INSERT INTO promo_redemptions (code, user_id, redeemed_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING", [clean, String(id), now]);
      if (!redeemed.rowCount) return { ok: false, error: "ALREADY_USED", message: "Ты уже использовал этот промокод." };
      const updated = (await client.query("UPDATE users SET points = points + $1 WHERE user_id = $2 RETURNING points", [promo.points, String(id)])).rows[0];
      return { ok: true, added: promo.points, points: updated?.points ?? 0 };
    }),
    listReviews: (limit = 15) => many(`
      SELECT r.id, r.user_id, r.message, r.created_at, u.username, u.first_name, u.last_name
      FROM reviews r LEFT JOIN users u ON u.user_id = r.user_id ORDER BY r.id DESC LIMIT $1
    `, [limit]),
    addPoints: (id, amount) => one("UPDATE users SET points = points + $1 WHERE user_id = $2 RETURNING *", [Number(amount), String(id)]),
    grantCompensation: ({ userId, adminUserId, requestId, amount, reason, createdAt }) => transaction(async (client) => {
      if (!Number.isSafeInteger(amount) || amount <= 0) throw new RangeError("Compensation amount must be a positive safe integer");
      if (!String(requestId) || !String(reason).trim() || String(reason).length > 500) {
        throw new TypeError("Compensation request ID and a reason of at most 500 characters are required");
      }
      if (String(userId) === String(adminUserId)) return null;
      const user = (await client.query("SELECT points FROM users WHERE user_id = $1 FOR UPDATE", [String(userId)])).rows[0];
      if (!user) return null;
      const existing = (await client.query("SELECT id FROM compensations WHERE request_id = $1", [String(requestId)])).rows[0];
      if (existing) {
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
      if (Number(user.points) + amount > 2147483647) throw new RangeError("Compensation exceeds the points limit");
      const updated = (await client.query("UPDATE users SET points = points + $1 WHERE user_id = $2 RETURNING points", [amount, String(userId)])).rows[0];
      const row = (await client.query(`
        INSERT INTO compensations (user_id, admin_user_id, request_id, amount, reason, created_at)
        VALUES ($1, $2, $3, $4, $5, $6) RETURNING id
      `, [String(userId), String(adminUserId), String(requestId), amount, String(reason), createdAt])).rows[0];
      return {
        compensationId: row.id,
        userId: String(userId),
        amount,
        reason: String(reason),
        createdAt,
        points: updated.points,
        duplicate: false
      };
    }),
    listCertificateDeliveries: (eventId) => many(
      "SELECT user_id, status FROM certificate_deliveries WHERE event_id = $1",
      [String(eventId)]
    ),
    setCertificateDelivery: (eventId, userId, status, error, updatedAt) => query(`
      INSERT INTO certificate_deliveries (event_id, user_id, status, error, updated_at)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (event_id, user_id) DO UPDATE SET
        status = EXCLUDED.status, error = EXCLUDED.error, updated_at = EXCLUDED.updated_at
    `, [String(eventId), String(userId), status, error || null, updatedAt]),
    buyShopItem: (id, itemId, cost, isFrame = false) => transaction(async (client) => {
      const user = (await client.query("SELECT * FROM users WHERE user_id = $1 FOR UPDATE", [String(id)])).rows[0];
      if (!user || !user.registered || user.blocked) return { ok: false, error: "NOT_ALLOWED" };
      const unlocked = JSON.parse(user.unlocked_items || "[]");
      if (unlocked.includes(itemId)) return { ok: false, error: "ALREADY_OWNED" };
      if (user.points < cost) return { ok: false, error: "NOT_ENOUGH_POINTS" };
      unlocked.push(itemId);
      const updated = (await client.query(
        "UPDATE users SET points = points - $1, unlocked_items = $2, active_frame = CASE WHEN $3 THEN $4 ELSE active_frame END WHERE user_id = $5 RETURNING *",
        [cost, JSON.stringify(unlocked), isFrame, itemId, String(id)]
      )).rows[0];
      return { ok: true, user: updated, unlocked };
    }),
    setActiveFrame: (id, frameId) => transaction(async (client) => {
      const user = (await client.query("SELECT unlocked_items FROM users WHERE user_id = $1", [String(id)])).rows[0];
      if (!user) return null;
      if (frameId && !JSON.parse(user.unlocked_items || "[]").includes(frameId)) return null;
      return (await client.query("UPDATE users SET active_frame = $1 WHERE user_id = $2 RETURNING *", [frameId || null, String(id)])).rows[0];
    }),
    claimDailyBonus: (id, now, amount = 5) => transaction(async (client) => {
      const user = (await client.query("SELECT * FROM users WHERE user_id = $1 FOR UPDATE", [String(id)])).rows[0];
      if (!user || !user.registered || user.blocked) return { claimed: false, points: user?.points ?? 0, nextBonusAt: 0 };
      const last = Number(user.daily_bonus_at || 0);
      if (now - last < 86400000) return { claimed: false, points: user.points, nextBonusAt: last + 86400000 };
      const updated = (await client.query("UPDATE users SET daily_bonus_at = $1, points = points + $2 WHERE user_id = $3 RETURNING points", [now, Number(amount), String(id)])).rows[0];
      return { claimed: true, prize: Number(amount), points: updated.points, nextBonusAt: now + 86400000 };
    }),
    setReferrer: async (id, referrerId) => {
      if (String(id) === String(referrerId)) return false;
      const result = await query(`
        UPDATE users SET referred_by = $1
        WHERE user_id = $2 AND registered = 0 AND referred_by IS NULL
          AND EXISTS (
            SELECT 1 FROM users referrer
            WHERE referrer.user_id = $1 AND referrer.registered = 1 AND referrer.blocked = 0
          )
      `, [String(referrerId), String(id)]);
      return result.rowCount > 0;
    },
    rewardReferrerIfNeeded: (id) => transaction(async (client) => {
      const user = (await client.query(`
        SELECT referred_by FROM users
        WHERE user_id = $1 AND registered = 1 AND blocked = 0
          AND referred_by IS NOT NULL AND referral_rewarded = 0
        FOR UPDATE
      `, [String(id)])).rows[0];
      if (!user) return null;
      const reward = await client.query(`
        UPDATE users SET points = points + 10
        WHERE user_id = $1 AND registered = 1 AND blocked = 0
        RETURNING user_id
      `, [user.referred_by]);
      if (!reward.rowCount) return null;
      const marked = await client.query(`
        UPDATE users SET referral_rewarded = 1
        WHERE user_id = $1 AND referral_rewarded = 0
      `, [String(id)]);
      if (!marked.rowCount) throw new Error("Referral reward was concurrently processed; transaction rolled back.");
      return user.referred_by;
    }),
    getReferralCount: async (id) => Number((await one(`
      SELECT COUNT(*) AS count FROM users
      WHERE referred_by = $1 AND registered = 1 AND referral_rewarded = 1
    `, [String(id)])).count),
    getUsersForDeadlineNotification: (now) => many(`
      SELECT user_id, deadline_at, notified_24h, notified_1h FROM users
      WHERE registered = 1 AND blocked = 0 AND deadline_at > $1
        AND ((deadline_at - $1 <= $2 AND notified_24h = 0) OR (deadline_at - $1 <= $3 AND notified_1h = 0))
    `, [now, 86400000, 3600000]),
    markDeadlineNotified: (id, type) => query(
      `UPDATE users SET ${type === "1h" ? "notified_1h" : "notified_24h"} = 1 WHERE user_id = $1`,
      [String(id)]
    ),
    getAllActiveUserIds: async () => (await many("SELECT user_id FROM users WHERE blocked = 0")).map((row) => row.user_id),
    getOrCreateUser: (profile, now) => transaction(async (client) => {
      const id = String(profile.id);
      await client.query("INSERT INTO users (user_id, username, joined_at, points) VALUES ($1, $2, $3, 20) ON CONFLICT (user_id) DO NOTHING", [id, profile.username || null, now]);
      return (await client.query("UPDATE users SET username = $1 WHERE user_id = $2 RETURNING *", [profile.username || null, id])).rows[0];
    }),
    registerUser: async (id, firstName, lastName, now, durationMs) => {
      const result = await query(`
        UPDATE users SET first_name = $1, last_name = $2, registered = 1, joined_at = $3, deadline_at = $4,
          points = 20, activity_day = NULL, activity_ms_today = 0, activity_remainder_ms = 0, activity_last_at = NULL
        WHERE user_id = $5 AND registered = 0 RETURNING *
      `, [firstName, lastName, now, now + durationMs, String(id)]);
      return result.rows[0] || await one("SELECT * FROM users WHERE user_id = $1", [String(id)]);
    },
    getOrnaments: (id) => many("SELECT id, kind, x, y, created_at FROM ornaments WHERE user_id = $1 ORDER BY id", [String(id)]),
    addOrnament: (data) => transaction(async (client) => {
      const userId = String(data.userId);
      await client.query("SELECT user_id FROM users WHERE user_id = $1 FOR UPDATE", [userId]);
      const count = Number((await client.query("SELECT COUNT(*) AS count FROM ornaments WHERE user_id = $1", [userId])).rows[0].count);
      if (count >= data.limit) return null;
      const ornament = (await client.query("INSERT INTO ornaments (user_id, kind, x, y, created_at) VALUES ($1, $2, $3, $4, $5) RETURNING id, kind, x, y, created_at", [userId, data.kind, data.x, data.y, data.createdAt])).rows[0];
      await client.query("UPDATE users SET points = points + 1 WHERE user_id = $1", [userId]);
      return ornament;
    }),
    removeOrnament: (userId, ornamentId) => transaction(async (client) => {
      const result = await client.query("DELETE FROM ornaments WHERE id = $1 AND user_id = $2 RETURNING user_id", [Number(ornamentId), String(userId)]);
      if (!result.rowCount) return false;
      await client.query("UPDATE users SET points = points - 1 WHERE user_id = $1", [String(userId)]);
      return true;
    }),
    recordActivity: (id, now, capMs, intervalMs) => transaction(async (client) => {
      const user = (await client.query("SELECT * FROM users WHERE user_id = $1 FOR UPDATE", [String(id)])).rows[0];
      if (!user?.registered) return null;
      const today = new Date(now).toISOString().slice(0, 10);
      if (user.activity_day !== today || !user.activity_last_at) {
        const activeMsToday = user.activity_day === today ? Number(user.activity_ms_today) : 0;
        const remainderMs = user.activity_day === today ? Number(user.activity_remainder_ms) : 0;
        await client.query("UPDATE users SET activity_day = $1, activity_ms_today = $2, activity_remainder_ms = $3, activity_last_at = $4 WHERE user_id = $5", [today, activeMsToday, remainderMs, now, String(id)]);
        return { points: user.points, activityMsToday: activeMsToday, activityPointsToday: Math.floor((activeMsToday - remainderMs) / intervalMs), awarded: 0 };
      }
      const delta = now - Number(user.activity_last_at);
      let activeMsToday = Number(user.activity_ms_today);
      let remainderMs = Number(user.activity_remainder_ms);
      let awarded = 0;
      if (delta > 0 && delta <= 20000 && activeMsToday < capMs) {
        const creditedMs = Math.min(delta, capMs - activeMsToday);
        activeMsToday += creditedMs;
        const accumulatedMs = remainderMs + creditedMs;
        awarded = Math.floor(accumulatedMs / intervalMs);
        remainderMs = accumulatedMs % intervalMs;
      } else if (delta > 20000 || delta <= 0) remainderMs = 0;
      const updated = (await client.query("UPDATE users SET activity_ms_today = $1, activity_remainder_ms = $2, activity_last_at = $3, points = points + $4 WHERE user_id = $5 RETURNING points", [activeMsToday, remainderMs, now, awarded, String(id)])).rows[0];
      return { points: updated.points, activityMsToday: activeMsToday, activityPointsToday: Math.floor((activeMsToday - remainderMs) / intervalMs), awarded };
    }),
    endActivity: (id) => query("UPDATE users SET activity_last_at = NULL WHERE user_id = $1", [String(id)]),
    setPendingAction: async (id, action, now) => action
      ? query("INSERT INTO pending_actions (user_id, action, created_at) VALUES ($1, $2, $3) ON CONFLICT (user_id) DO UPDATE SET action = EXCLUDED.action, created_at = EXCLUDED.created_at", [String(id), action, now])
      : query("DELETE FROM pending_actions WHERE user_id = $1", [String(id)]),
    getPendingAction: async (id) => (await one("SELECT action FROM pending_actions WHERE user_id = $1", [String(id)]))?.action || null,
    addComplaint: async (id, message, now) => (await query("INSERT INTO complaints (user_id, message, created_at) VALUES ($1, $2, $3) RETURNING id, user_id, message, created_at, status", [String(id), message, now])).rows[0],
    listOpenComplaints: (limit, offset) => many(`
      SELECT c.id, c.user_id, c.message, c.created_at, u.username, u.first_name, u.last_name
      FROM complaints c JOIN users u ON u.user_id = c.user_id WHERE c.status = 'open'
      ORDER BY c.created_at DESC, c.id DESC LIMIT $1 OFFSET $2
    `, [limit, offset]),
    countOpenComplaints: async () => Number((await one("SELECT COUNT(*) AS count FROM complaints WHERE status = 'open'")).count),
    resolveComplaint: async (id, now, adminId) => (await query("UPDATE complaints SET status = 'resolved', resolved_at = $1, resolved_by = $2 WHERE id = $3 AND status = 'open'", [now, String(adminId), Number(id)])).rowCount > 0,
    setBlocked: (id, blocked) => one("UPDATE users SET blocked = $1 WHERE user_id = $2 RETURNING *", [blocked ? 1 : 0, String(id)]),
    listUsers: () => many(`
      SELECT u.*, COUNT(o.id)::INTEGER AS ornament_count,
        (SELECT COUNT(*)::INTEGER FROM users invited
         WHERE invited.referred_by = u.user_id
           AND invited.registered = 1 AND invited.referral_rewarded = 1) AS referral_count
      FROM users u
      LEFT JOIN ornaments o ON o.user_id = u.user_id GROUP BY u.user_id
      ORDER BY u.points DESC, u.joined_at ASC, u.user_id ASC
    `),
    isRegistrationOpen: async () => (await one("SELECT value FROM settings WHERE key = 'registration_open'"))?.value === "1",
    setRegistrationOpen: (isOpen) => query("UPDATE settings SET value = $1 WHERE key = 'registration_open'", [isOpen ? "1" : "0"]),
    setWinner: (id, selectedAt) => transaction(async (client) => {
      const winner = await client.query(
        "INSERT INTO settings (key, value) VALUES ('winner_user_id', $1) ON CONFLICT (key) DO NOTHING",
        [String(id)]
      );
      if (!winner.rowCount) return false;
      await client.query(
        "INSERT INTO settings (key, value) VALUES ('winner_selected_at', $1) ON CONFLICT (key) DO NOTHING",
        [String(selectedAt)]
      );
      return true;
    }),
    getWinner: async () => {
      const id = (await one("SELECT value FROM settings WHERE key = 'winner_user_id'"))?.value;
      if (!id) return null;
      const selectedAt = Number((await one("SELECT value FROM settings WHERE key = 'winner_selected_at'"))?.value);
      const user = await one("SELECT username FROM users WHERE user_id = $1", [id]);
      return user ? { userId: id, username: user.username, selectedAt } : null;
    }
  };
}
