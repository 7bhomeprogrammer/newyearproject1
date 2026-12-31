import dotenv from "dotenv";
import crypto from "node:crypto";
import path from "node:path";
import express from "express";
import { createDatabase } from "./database.js";
import { renderTreePng } from "./tree-image.js";
import { renderCertificate } from "./certificate.js";
import { createUserRateLimiter } from "./security.js";

dotenv.config({ path: path.resolve(".env") });
dotenv.config({ path: path.resolve("data/.env"), override: false });

const app = express();
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});
app.use(express.json({ limit: "32kb" }));
app.use(express.static(path.resolve("public")));

const ADMIN_ID = process.env.ADMIN_ID || (process.env.VERCEL ? "" : "2084467093");
if (!/^\d+$/.test(ADMIN_ID || "")) {
  throw new Error("ADMIN_ID must be set to the Telegram user ID of the organizer");
}
const CONTEST_DURATION_MS = 72 * 60 * 60 * 1000;
const MAX_ORNAMENTS = 9999;
const ACTIVITY_INTERVAL_MS = 15 * 1000;
const ACTIVITY_CAP_MS_PER_DAY = 60 * 60 * 1000;
const ADMIN_PAGE_SIZE = 6;
const COMPENSATION_PAGE_SIZE = 6;
const COMPLAINTS_PAGE_SIZE = 5;
const botToken = process.env.BOT_TOKEN;
if (process.env.VERCEL && !botToken) throw new Error("BOT_TOKEN must be configured on Vercel");
const publicBaseUrl = (process.env.PUBLIC_BASE_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/+$/, "");
const webAppUrl = (process.env.WEB_APP_URL || publicBaseUrl).replace(/\/+$/, "");
if (process.env.VERCEL && (!process.env.PUBLIC_BASE_URL || !process.env.WEB_APP_URL)) {
  throw new Error("PUBLIC_BASE_URL and WEB_APP_URL must be configured on Vercel");
}
const webhookSecret = process.env.WEBHOOK_SECRET
  || (process.env.VERCEL ? "" : crypto.randomBytes(32).toString("hex"));
if (!webhookSecret || !/^[A-Za-z0-9_-]{1,256}$/.test(webhookSecret)) {
  throw new Error("WEBHOOK_SECRET must contain 1-256 letters, numbers, underscores, or hyphens");
}
const cronSecret = process.env.CRON_SECRET;
if (process.env.VERCEL && !cronSecret) throw new Error("CRON_SECRET must be configured on Vercel");
let webhookConfigured = false;
const database = await createDatabase(process.env.DATABASE_PATH || path.resolve("data/class-tree.sqlite"));
const apiRateLimit = createUserRateLimiter({ limit: 240, windowMs: 60 * 1000 });
const ornamentKinds = new Set([
  "red-ball",
  "blue-ball",
  "gold-ball",
  "silver-ball",
  "star",
  "snowflake",
  "bell",
  "candy-cane",
  "gift",
  "gingerbread",
  "bow",
  "emerald-ball",
  "purple-ball",
  "icicle",
  "snowman",
  "cone",
  "angel",
  "lantern",
  "rose-ball",
  "turquoise-ball",
  "candle",
  "sock",
  "mitten",
  "deer",
  "moon",
  "heart",
  "cookie",
  "crown",
  "santa",
  "snow-maiden",
  "golden-deer",
  "crystal-ball",
  "polar-bear",
  "sleigh",
  "holly",
  "snow-globe",
  "penguin",
  "fox",
  "star-comet",
  "pine-sprig",
  "double-bells",
  "peppermint",
  "gingerbread-house",
  "ice-crystal",
  "striped-ball",
  "wreath",
  "snow-angel",
  "tiny-train",
  "cocoa"
]);

const SHOP_ITEMS = {
  santa: { id: "santa", type: "ornament", price: 150, name: "Дед Мороз", rarity: "Легендарный" },
  "snow-maiden": { id: "snow-maiden", type: "ornament", price: 75, name: "Снегурочка", rarity: "Эпический" },
  "golden-deer": { id: "golden-deer", type: "ornament", price: 50, name: "Золотой олень", rarity: "Редкий" },
  sleigh: { id: "sleigh", type: "ornament", price: 40, name: "Волшебные сани", rarity: "Редкий" },
  "crystal-ball": { id: "crystal-ball", type: "ornament", price: 35, name: "Хрустальный шар", rarity: "Редкий" },
  "polar-bear": { id: "polar-bear", type: "ornament", price: 25, name: "Северный мишка", rarity: "Необычный" },
  "gold-frame": { id: "gold-frame", type: "frame", price: 100, name: "Золотая рамка", rarity: "Легендарная" },
  "ice-frame": { id: "ice-frame", type: "frame", price: 50, name: "Ледяная рамка", rarity: "Редкая" },
  "fire-frame": { id: "fire-frame", type: "frame", price: 30, name: "Огненная рамка", rarity: "Необычная" },
  "neon-frame": { id: "neon-frame", type: "frame", price: 20, name: "Неоновая рамка", rarity: "Обычная" },
  "emerald-frame": { id: "emerald-frame", type: "frame", price: 150, name: "Изумрудная рамка", rarity: "Редкая" },
  "diamond-frame": { id: "diamond-frame", type: "frame", price: 300, name: "Алмазная рамка", rarity: "Эпическая" },
  "rainbow-frame": { id: "rainbow-frame", type: "frame", price: 500, name: "Радужная рамка", rarity: "Мифическая" },
  "vip-badge": { id: "vip-badge", type: "badge", price: 2100, name: "VIP значок", rarity: "Мифический" }
};

if (!/^[A-Za-z0-9_-]{1,256}$/.test(webhookSecret)) {
  throw new Error("WEBHOOK_SECRET must contain 1-256 letters, numbers, underscores, or hyphens");
}

function validateTelegramInitData(initData) {
  if (!botToken || !initData) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  params.delete("hash");
  const authDate = Number(params.get("auth_date"));
  if (!authDate || Math.abs(Date.now() / 1000 - authDate) > 24 * 60 * 60) return null;

  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(botToken).digest();
  const calculated = crypto.createHmac("sha256", secret).update(dataCheckString).digest("hex");
  if (!hash || Buffer.from(hash).length !== Buffer.from(calculated).length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(calculated))) return null;

  try {
    const user = JSON.parse(params.get("user") || "{}");
    return user.id ? user : null;
  } catch {
    return null;
  }
}

async function telegramMethod(method, body) {
  if (!botToken) throw new Error("BOT_TOKEN is not configured");
  const response = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  const result = await response.json();
  if (!result.ok) throw new Error(result.description || `Telegram ${method} failed`);
  return result.result;
}

async function telegramPhoto(chatId, photo, caption, replyMarkup) {
  if (!botToken) throw new Error("BOT_TOKEN is not configured");
  const form = new FormData();
  form.set("chat_id", String(chatId));
  form.set("caption", caption.slice(0, 1024));
  form.set("photo", new Blob([photo], { type: "image/png" }), "class-tree.png");
  if (replyMarkup) form.set("reply_markup", JSON.stringify(replyMarkup));

  const response = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
    method: "POST",
    body: form
  });
  const result = await response.json();
  if (!result.ok) throw new Error(result.description || "Telegram sendPhoto failed");
  return result.result;
}

let botUsername = null;
let adminBroadcastPending = false;
let adminBroadcastDraft = null;
let adminBroadcastRunning = false;
let adminPromoPending = false;
let adminTreeDeliveryRunning = false;
const reviewPending = new Set();
const quizAnswered = new Map();
const dailyRiddles = [
  { q: "❄️ Без рук, без ног, а рисовать умеет. Что это?", options: ["Мороз", "Ветер", "Снегирь"], correct: 0 },
  { q: "🎄 Зимой и летом одним цветом. Что это?", options: ["Берёза", "Ёлка", "Сосна"], correct: 1 },
  { q: "⛄ Скатерть бела весь свет одела. Что это?", options: ["Туман", "Облако", "Снег"], correct: 2 },
  { q: "🎅 Кто приносит подарки в новогоднюю ночь?", options: ["Дед Мороз", "Снеговик", "Леший"], correct: 0 }
];
function getTodayRiddle() {
  const day = new Date().toISOString().slice(0, 10);
  const idx = day.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % dailyRiddles.length;
  return { day, ...dailyRiddles[idx] };
}

async function getBotUsername() {
  if (botUsername) return botUsername;
  const me = await telegramMethod("getMe");
  botUsername = me.username;
  return botUsername;
}

function userKeyboard() {
  return {
    keyboard: [
      [{ text: "📊 Моя статистика" }, { text: "🏆 Топ-5" }],
      [{ text: "📸 Моя ёлка" }, { text: "🎯 Загадка дня" }],
      [{ text: "🎁 Пригласить друга" }, { text: "💬 Оставить отзыв" }],
      [{ text: "📝 Подать жалобу" }]
    ],
    resize_keyboard: true,
    is_persistent: true
  };
}

function adminKeyboard() {
  return {
    keyboard: [
      [{ text: "📱 Админ Mini App", web_app: { url: webAppUrl } }],
      [{ text: "📊 Статистика" }, { text: "📩 Жалобы" }],
      [{ text: "⭐ Отзывы" }, { text: "📢 Рассылка" }],
      [{ text: "📥 Экспорт CSV" }, { text: "🔗 Ссылка для группы" }],
      [{ text: "🎟 Промокод" }, { text: "⏱ Активность" }],
      [{ text: "🎁 Компенсация баллов" }, { text: "🎓 Сертификат-превью" }],
      [{ text: "🎄 Все ёлки участников" }]
    ],
    resize_keyboard: true,
    is_persistent: true
  };
}

async function authenticate(req, res) {
  const profile = validateTelegramInitData(req.get("x-telegram-init-data"));
  if (!profile) {
    res.status(401).json({ error: "INVALID_SESSION", message: "Открой Mini App через Telegram-бота." });
    return null;
  }
  const rate = apiRateLimit(profile.id);
  if (!rate.allowed) {
    res.setHeader("Retry-After", String(rate.retryAfterSeconds));
    res.status(429).json({ error: "RATE_LIMITED", message: "Слишком много запросов. Попробуй немного позже." });
    return null;
  }

  let user = await database.getUser(profile.id);
  if (!user && String(profile.id) !== ADMIN_ID && !await database.isRegistrationOpen()) {
    res.status(403).json({ error: "REGISTRATION_CLOSED", message: "Регистрация уже закрыта." });
    return null;
  }
  user = await database.getOrCreateUser(profile, Date.now());
  if (String(profile.id) !== ADMIN_ID && !user.registered && await database.isRegistrationOpen()) {
    user = await database.registerUser(
      user.user_id,
      (profile.first_name || "Участник").slice(0, 60),
      (profile.last_name || "").slice(0, 60),
      Date.now(),
      CONTEST_DURATION_MS
    );
    await rewardReferrerFor(user.user_id);
  }

  user = await database.getOrCreateUser(profile, Date.now());
  if (user.blocked && user.user_id !== ADMIN_ID) {
    res.status(403).json({ error: "BLOCKED", message: "Доступ к конкурсу ограничен администратором." });
    return null;
  }
  return user;
}

async function authenticateAdmin(req, res) {
  const profile = validateTelegramInitData(req.get("x-telegram-init-data"));
  if (!profile) {
    res.status(401).json({ error: "INVALID_SESSION", message: "Открой Mini App через Telegram-бота." });
    return null;
  }
  if (String(profile.id) !== ADMIN_ID) {
    res.status(403).json({ error: "ADMIN_REQUIRED", message: "Этот раздел доступен только организатору." });
    return null;
  }
  const rate = apiRateLimit(profile.id);
  if (!rate.allowed) {
    res.setHeader("Retry-After", String(rate.retryAfterSeconds));
    res.status(429).json({ error: "RATE_LIMITED", message: "Слишком много запросов. Попробуй немного позже." });
    return null;
  }
  return database.getOrCreateUser(profile, Date.now());
}

function adminRoute(name, handler) {
  return async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    try {
      const admin = await authenticateAdmin(req, res);
      if (!admin) return;
      await handler(req, res, admin);
    } catch (error) {
      console.error(`Admin Mini App ${name} failed:`, error.message);
      if (!res.headersSent) {
        res.status(500).json({ error: "ADMIN_ACTION_FAILED", message: "Не удалось выполнить действие. Попробуй ещё раз." });
      }
    }
  };
}

async function contestantUsers() {
  return (await database.listUsers()).filter((user) => user.user_id !== ADMIN_ID && user.registered && !user.blocked);
}

async function contestantTreesToReview() {
  return (await database.listUsers()).filter(
    (user) => user.user_id !== ADMIN_ID && user.registered && !user.blocked && user.ornament_count > 0
  );
}

async function notifyWinner(userId) {
  try {
    await telegramMethod("sendMessage", {
      chat_id: userId,
      text: "Поздравляем! Твоя ёлка победила в новогоднем конкурсе 🎄 Напиши организатору, чтобы узнать про секретный подарок."
    });
    return null;
  } catch (error) {
    console.error(`Winner notification failed for user ${userId}:`, error.message);
    return error.message;
  }
}

async function broadcastWinner(userId, user) {
  const ornaments = await database.getOrnaments(userId);
  const png = await renderTreePng(ornaments);
  const name = participantSummary(user).name;
  const recipients = (await database.getAllActiveUserIds())
    .filter((id) => id !== String(userId) && id !== ADMIN_ID);
  for (const recipientId of recipients) {
    try {
      const leaderboard = await publicLeaderboard(recipientId);
      await telegramPhoto(
        recipientId,
        png,
        `🎉 Итоги конкурса «Украшай Елку»!\n🏆 Победитель: ${name}\n📊 Твоё финальное место: ${leaderboard.ownRank || "—"}`
      );
    } catch (error) {
      console.error(`Winner announcement failed for user ${recipientId}:`, error.message);
    }
  }
}

async function rewardReferrerFor(userId) {
  const referrerId = await database.rewardReferrerIfNeeded(userId);
  if (!referrerId) return;
  void telegramMethod("sendMessage", {
    chat_id: referrerId,
    text: "Твой друг зарегистрировался по твоей ссылке! Тебе начислено +10 баллов 🎁"
  }).catch((error) => {
    console.error(`Referral reward notification failed for user ${referrerId}:`, error.message);
  });
}

async function publicLeaderboard(userId) {
  const contestants = (await contestantUsers())
    .sort((a, b) => b.points - a.points || a.joined_at - b.joined_at || a.user_id.localeCompare(b.user_id));
  const entries = contestants.map((user, index) => ({
    rank: index + 1,
    username: user.username ? `@${user.username}` : "Без username",
    points: user.points,
    userId: user.user_id,
    frame: user.active_frame || null,
    frames: JSON.parse(user.unlocked_items || "[]").filter((id) => id.endsWith("-frame")),
    isVip: JSON.parse(user.unlocked_items || "[]").includes("vip-badge")
  }));
  const ownEntry = entries.find((entry) => entry.userId === String(userId)) || null;
  return {
    top: entries.slice(0, 15),
    ownRank: ownEntry ? { rank: ownEntry.rank, points: ownEntry.points } : null,
    total: entries.length
  };
}

async function allContestDeadlinesPassed() {
  const contestants = await contestantUsers();
  return contestants.length > 0 && contestants.every((user) => user.deadline_at <= Date.now());
}

async function canSelectWinner() {
  return !(await database.isRegistrationOpen()) && await allContestDeadlinesPassed();
}

async function processDeadlineNotifications(now = Date.now()) {
  const due = await database.getUsersForDeadlineNotification(now);
  let sent = 0;
  let failed = 0;
  for (const item of due) {
    const leftMs = item.deadline_at - now;
    const type = leftMs <= 60 * 60 * 1000 ? "1h" : "24h";
    try {
      await telegramMethod("sendMessage", {
        chat_id: item.user_id,
        text: type === "1h"
          ? "Остался меньше 1 часа до конца твоего времени на украшение ёлки! Успей доделать."
          : "До конца твоего времени на украшение ёлки осталось меньше 24 часов!"
      });
      await database.markDeadlineNotified(item.user_id, type);
      sent += 1;
    } catch (error) {
      failed += 1;
      console.error(`Deadline notification failed for user ${item.user_id}:`, error.message);
    }
  }
  return { sent, failed };
}

function isTreePosition(x, y) {
  if (y < 62 || y > 340) return false;
  const maxWidth = Math.min(140, 22 + (y - 50) * 0.45);
  return Math.abs(x - 180) <= maxWidth;
}

function validName(value) {
  if (typeof value !== "string") return null;
  const name = value.trim().replace(/\s+/g, " ");
  if (name.length < 1 || name.length > 60 || /[\u0000-\u001f\u007f]/.test(name)) return null;
  return name;
}

function participantSummary(user) {
  const name = [user.first_name, user.last_name].filter(Boolean).join(" ");
  const username = user.username ? `@${user.username}` : "без username";
  const registration = user.registered ? "готов" : "не завершена";
  return { name: name || "Имя не указано", username, registration };
}

async function statsKeyboard(users, page) {
  const totalPages = Math.max(1, Math.ceil(users.length / ADMIN_PAGE_SIZE));
  const safePage = Math.min(Math.max(0, page), totalPages - 1);
  const pageUsers = users.slice(safePage * ADMIN_PAGE_SIZE, (safePage + 1) * ADMIN_PAGE_SIZE);
  const rows = pageUsers.map((user) => {
    const summary = participantSummary(user);
    const label = `${summary.name} · ${summary.username}`.slice(0, 38);
    return [
      { text: `🎄 ${label} · 🎁${Number(user.referral_count) || 0}`, callback_data: `adm:tree:${user.user_id}` },
      {
        text: user.blocked ? "Разблокировать" : "Блок",
        callback_data: `adm:block:${user.user_id}:${user.blocked ? 0 : 1}:${safePage}`
      }
    ];
  });
  const pageButtons = [];
  if (safePage > 0) pageButtons.push({ text: "⬅️ Назад", callback_data: `adm:stats:${safePage - 1}` });
  if (safePage < totalPages - 1) pageButtons.push({ text: "Дальше ➡️", callback_data: `adm:stats:${safePage + 1}` });
  if (pageButtons.length) rows.push(pageButtons);
  const registrationOpen = await database.isRegistrationOpen();
  rows.push([{
    text: registrationOpen ? "🔒 Закрыть регистрацию" : "🔓 Открыть регистрацию",
    callback_data: `adm:registration:${registrationOpen ? 0 : 1}:${safePage}`
  }]);
  return { inline_keyboard: rows };
}

async function statsText(users) {
  const participants = users.filter((user) => user.registered);
  const blocked = users.filter((user) => user.blocked).length;
  const decorated = participants.filter((user) => user.ornament_count > 0).length;
  const today = new Date().toISOString().slice(0, 10);
  const activeToday = participants.filter(
    (user) => !user.blocked && user.activity_day === today && user.activity_ms_today > 0
  ).length;
  const pending = users.length - participants.length;
  const referralTotal = users.reduce((total, user) => total + (Number(user.referral_count) || 0), 0);
  const certificates = (await database.listCertificateDeliveries("new-year-2027"))
    .reduce((counts, delivery) => {
      if (delivery.status === "sent") counts.sent += 1;
      if (delivery.status === "failed") counts.failed += 1;
      return counts;
    }, { sent: 0, failed: 0 });
  const registration = await database.isRegistrationOpen() ? "открыта" : "закрыта";
  const winner = await database.getWinner();
  return [
    "📊 СТАТИСТИКА НОВОГОДНЕЙ ЁЛКИ",
    `Участников: ${participants.length}`,
    `Активны сегодня: ${activeToday}`,
    `Ещё не заполнили форму: ${pending}`,
    `Украсили ёлку: ${decorated}`,
    `Заблокированы: ${blocked}`,
    `Успешные приглашения: ${referralTotal}`,
    `Сертификаты отправлены: ${certificates.sent}`,
    `Ошибки доставки сертификатов: ${certificates.failed}`,
    `Неразобранные жалобы: ${await database.countOpenComplaints()}`,
    `Регистрация: ${registration}`,
    winner ? `Победитель уже выбран: ${winner.username ? `@${winner.username}` : "без username"}` : "Победитель ещё не выбран.",
    "",
    "Нажми на участника, чтобы посмотреть его ёлку."
  ].join("\n");
}

async function sendStatsPage(chatId, page = 0, messageId = null) {
  const users = (await database.listUsers()).filter((user) => user.user_id !== ADMIN_ID);
  const text = await statsText(users);
  const replyMarkup = await statsKeyboard(users, page);
  if (messageId) {
    return telegramMethod("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text,
      reply_markup: replyMarkup
    });
  }
  return telegramMethod("sendMessage", { chat_id: chatId, text, reply_markup: replyMarkup });
}

function compensationKeyboard(users, page) {
  const totalPages = Math.max(1, Math.ceil(users.length / COMPENSATION_PAGE_SIZE));
  const safePage = Math.min(Math.max(0, page), totalPages - 1);
  const pageUsers = users.slice(
    safePage * COMPENSATION_PAGE_SIZE,
    (safePage + 1) * COMPENSATION_PAGE_SIZE
  );
  const rows = pageUsers.map((user) => {
    const summary = participantSummary(user);
    return [{
      text: `${summary.name} · ${summary.username}`.slice(0, 55),
      callback_data: `adm:compensate-user:${user.user_id}:${safePage}`
    }];
  });
  const pageButtons = [];
  if (safePage > 0) pageButtons.push({ text: "⬅️ Назад", callback_data: `adm:compensate-page:${safePage - 1}` });
  if (safePage < totalPages - 1) pageButtons.push({ text: "Дальше ➡️", callback_data: `adm:compensate-page:${safePage + 1}` });
  if (pageButtons.length) rows.push(pageButtons);
  rows.push([{ text: "❌ Отмена", callback_data: "adm:compensate-cancel" }]);
  return { inline_keyboard: rows };
}

async function sendCompensationPage(chatId, page = 0, messageId = null) {
  const users = (await database.listUsers()).filter((user) => user.user_id !== ADMIN_ID);
  const text = users.length
    ? "🎁 Выбери участника, которому начислить компенсацию:"
    : "Пока нет участников для компенсации.";
  const replyMarkup = compensationKeyboard(users, page);
  if (messageId) {
    return telegramMethod("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text,
      reply_markup: replyMarkup
    });
  }
  return telegramMethod("sendMessage", { chat_id: chatId, text, reply_markup: replyMarkup });
}

function complaintsKeyboard(complaints, page, total) {
  const totalPages = Math.max(1, Math.ceil(total / COMPLAINTS_PAGE_SIZE));
  const safePage = Math.min(Math.max(0, page), totalPages - 1);
  const rows = complaints.map((complaint) => [{
    text: `✅ Закрыть жалобу #${complaint.id}`,
    callback_data: `adm:resolve:${complaint.id}:${safePage}`
  }]);
  const pageButtons = [];
  if (safePage > 0) pageButtons.push({ text: "⬅️ Назад", callback_data: `adm:complaints:${safePage - 1}` });
  if (safePage < totalPages - 1) pageButtons.push({ text: "Дальше ➡️", callback_data: `adm:complaints:${safePage + 1}` });
  if (pageButtons.length) rows.push(pageButtons);
  return rows.length ? { inline_keyboard: rows } : undefined;
}

function complaintPageText(complaints, total, page) {
  if (!total) return "📩 Новых жалоб нет.";
  const sections = complaints.map((complaint) => {
    const summary = participantSummary(complaint);
    const date = new Date(complaint.created_at).toLocaleString("ru-RU");
    const body = complaint.message.length > 650 ? `${complaint.message.slice(0, 650)}…` : complaint.message;
    return `#${complaint.id} · ${summary.name} (${summary.username}) · ${date}\n${body}`;
  });
  return `📩 ЖАЛОБЫ · страница ${page + 1}\n\n${sections.join("\n\n──────────\n\n")}`;
}

async function sendComplaintsPage(chatId, page = 0, messageId = null) {
  const total = await database.countOpenComplaints();
  const totalPages = Math.max(1, Math.ceil(total / COMPLAINTS_PAGE_SIZE));
  const safePage = Math.min(Math.max(0, page), totalPages - 1);
  const complaints = await database.listOpenComplaints(COMPLAINTS_PAGE_SIZE, safePage * COMPLAINTS_PAGE_SIZE);
  const text = complaintPageText(complaints, total, safePage);
  const replyMarkup = complaintsKeyboard(complaints, safePage, total);
  if (messageId) {
    return telegramMethod("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text,
      reply_markup: replyMarkup || { inline_keyboard: [] }
    });
  }
  return telegramMethod("sendMessage", {
    chat_id: chatId,
    text,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {})
  });
}

async function sendParticipantTree(chatId, userId) {
  const user = await database.getUser(userId);
  if (!user || user.user_id === ADMIN_ID) throw new Error("Участник не найден.");
  const ornaments = await database.getOrnaments(userId);
  const summary = participantSummary(user);
  const png = await renderTreePng(ornaments);
  const caption = `🎄 Ёлка участника\n${summary.name} · ${summary.username}\nБаллы: ${user.points} · Украшений: ${ornaments.length}/20\nСтатус: ${user.blocked ? "заблокирован" : summary.registration}`;
  const buttons = [];
  if (user.registered && !user.blocked && ornaments.length > 0 && !await database.getWinner()) {
    buttons.push({ text: "🏆 Выбрать победителем", callback_data: `adm:winner:${user.user_id}` });
  }
  buttons.push({ text: "↩️ К статистике", callback_data: "adm:stats:0" });
  return telegramPhoto(chatId, png, caption, { inline_keyboard: [buttons] });
}

async function sendAllParticipantTrees(chatId, users) {
  let sent = 0;
  let failed = 0;
  for (let index = 0; index < users.length; index += 1) {
    const user = users[index];
    try {
      const current = await database.getUser(user.user_id);
      if (!current || !current.registered || current.blocked || current.user_id === ADMIN_ID) continue;
      const ornaments = await database.getOrnaments(user.user_id);
      if (ornaments.length === 0) continue;
      await sendParticipantTree(chatId, user.user_id);
      sent += 1;
    } catch (error) {
      failed += 1;
      console.error(`Admin tree delivery failed for participant ${user.user_id}:`, error.message);
    }

    if (index + 1 < users.length) await new Promise((resolve) => setTimeout(resolve, 1100));
  }

  await telegramMethod("sendMessage", {
    chat_id: chatId,
    text: `✅ Отправка ёлок завершена.\nОтправлено: ${sent}\nОшибок: ${failed}`,
    reply_markup: adminKeyboard()
  });
}

async function deliverAdminBroadcast(draft) {
  const recipients = (await database.getAllActiveUserIds())
    .filter((id) => String(id) !== ADMIN_ID);
  let sent = 0;
  let failed = 0;
  for (const id of recipients) {
    try {
      if (draft.photoId) {
        await telegramMethod("sendPhoto", {
          chat_id: id,
          photo: draft.photoId,
          ...(draft.caption ? { caption: draft.caption } : {})
        });
      } else {
        await telegramMethod("sendMessage", { chat_id: id, text: draft.text });
      }
      sent += 1;
    } catch (error) {
      failed += 1;
      console.error(`Admin broadcast delivery failed for user ${id}:`, error.message);
    }
  }
  await telegramMethod("sendMessage", {
    chat_id: draft.chatId,
    text: `📢 Рассылка завершена.\nДоставлено: ${sent}\nОшибок: ${failed}`,
    reply_markup: adminKeyboard()
  });
}

async function handleAdminCallback(callback) {
  const chatId = callback.message?.chat?.id;
  const messageId = callback.message?.message_id;
  const parts = (callback.data || "").split(":");
  const action = parts[1];

  if (parts[0] === "quiz") {
    const chosen = Number(parts[1]);
    const riddle = getTodayRiddle();
    const uid = String(callback.from.id);
    if (quizAnswered.get(uid) === riddle.day) {
      await telegramMethod("sendMessage", { chat_id: chatId, text: "⏳ Ты уже отвечал на загадку сегодня." });
      return;
    }
    quizAnswered.set(uid, riddle.day);
    if (chosen === riddle.correct) {
      const updated = await database.addPoints(uid, 3);
      await telegramMethod("sendMessage", {
        chat_id: chatId,
        text: `✅ Верно! Это «${riddle.options[riddle.correct]}». Тебе начислено +3 балла (всего: ${updated?.points ?? 0}).`
      });
    } else {
      await telegramMethod("sendMessage", {
        chat_id: chatId,
        text: `❌ Не угадал! Правильный ответ: «${riddle.options[riddle.correct]}». Попробуй завтра!`
      });
    }
    return;
  }

  if (action === "broadcast-cancel") {
    if (!adminBroadcastDraft || String(adminBroadcastDraft.chatId) !== String(chatId)) {
      await telegramMethod("editMessageText", {
        chat_id: chatId,
        message_id: messageId,
        text: "Черновик рассылки уже отменён или не найден."
      });
      return;
    }
    adminBroadcastDraft = null;
    await telegramMethod("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text: "Рассылка отменена."
    });
  } else if (action === "broadcast-confirm") {
    if (!adminBroadcastDraft || String(adminBroadcastDraft.chatId) !== String(chatId)) {
      await telegramMethod("editMessageText", {
        chat_id: chatId,
        message_id: messageId,
        text: "Черновик рассылки уже обработан или не найден."
      });
      return;
    }
    if (adminBroadcastRunning) {
      await telegramMethod("sendMessage", { chat_id: chatId, text: "Другая рассылка уже выполняется." });
      return;
    }
    const draft = adminBroadcastDraft;
    adminBroadcastDraft = null;
    adminBroadcastRunning = true;
    try {
      await telegramMethod("editMessageText", {
        chat_id: chatId,
        message_id: messageId,
        text: "✅ Рассылка подтверждена и запущена."
      });
    } catch (error) {
      adminBroadcastDraft = draft;
      adminBroadcastRunning = false;
      throw error;
    }
    void deliverAdminBroadcast(draft)
      .catch(async (error) => {
        console.error("Admin broadcast failed:", error.message);
        try {
          await telegramMethod("sendMessage", {
            chat_id: draft.chatId,
            text: "Не удалось завершить рассылку. Проверь логи сервера.",
            reply_markup: adminKeyboard()
          });
        } catch (notificationError) {
          console.error("Admin broadcast failure notification failed:", notificationError.message);
        }
      })
      .finally(() => {
        adminBroadcastRunning = false;
      });
  } else if (action === "stats") {
    const page = Number(parts[2]) || 0;
    await sendStatsPage(chatId, page, callback.message?.photo?.length ? null : messageId);
  } else if (action === "trees-cancel") {
    await telegramMethod("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text: "Отправка ёлок отменена."
    });
  } else if (action === "trees-send") {
    if (adminTreeDeliveryRunning) {
      await telegramMethod("sendMessage", { chat_id: chatId, text: "Отправка ёлок уже выполняется." });
      return;
    }
    const users = await contestantTreesToReview();
    if (adminTreeDeliveryRunning) {
      await telegramMethod("sendMessage", { chat_id: chatId, text: "Отправка ёлок уже выполняется." });
      return;
    }
    if (!users.length) {
      await telegramMethod("editMessageText", {
        chat_id: chatId,
        message_id: messageId,
        text: "Оформленных ёлок для отправки больше нет."
      });
      return;
    }
    adminTreeDeliveryRunning = true;
    await telegramMethod("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text: `Начинаю отправлять оформленные ёлки: ${users.length}.`
    });
    void sendAllParticipantTrees(chatId, users)
      .catch(async (error) => {
        console.error("Bulk admin tree delivery failed:", error.message);
        try {
          await telegramMethod("sendMessage", {
            chat_id: chatId,
            text: "Не удалось завершить отправку ёлок. Проверь логи сервера."
          });
        } catch (notificationError) {
          console.error("Bulk tree delivery failure notification failed:", notificationError.message);
        }
      })
      .finally(() => {
        adminTreeDeliveryRunning = false;
      });
  } else if (action === "tree") {
    await sendParticipantTree(chatId, parts[2]);
  } else if (action === "block") {
    const [, , userId, blockedValue, pageValue] = parts;
    const user = await database.getUser(userId);
    if (!user || user.user_id === ADMIN_ID) throw new Error("Участник не найден.");
    await database.setBlocked(userId, blockedValue === "1");
    await sendStatsPage(chatId, Number(pageValue) || 0, messageId);
  } else if (action === "registration") {
    const [, , openValue, pageValue] = parts;
    await database.setRegistrationOpen(openValue === "1");
    await sendStatsPage(chatId, Number(pageValue) || 0, messageId);
  } else if (action === "complaints") {
    await sendComplaintsPage(chatId, Number(parts[2]) || 0, messageId);
  } else if (action === "resolve") {
    await database.resolveComplaint(parts[2], Date.now(), ADMIN_ID);
    await sendComplaintsPage(chatId, Number(parts[3]) || 0, messageId);
  } else if (action === "compensate") {
    await sendCompensationPage(chatId, 0, messageId);
  } else if (action === "compensate-page") {
    await sendCompensationPage(chatId, Number(parts[2]) || 0, messageId);
  } else if (action === "compensate-cancel") {
    await database.setPendingAction(String(callback.from.id), null);
    await telegramMethod("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text: "Компенсация отменена."
    });
  } else if (action === "compensate-user") {
    const userId = parts[2];
    const target = await database.getUser(userId);
    if (!target || target.user_id === ADMIN_ID) throw new Error("Участник не найден.");
    await database.getOrCreateUser(callback.from, Date.now());
    await database.setPendingAction(
      String(callback.from.id),
      `compensation:reason:${target.user_id}:${crypto.randomUUID()}`,
      Date.now()
    );
    await telegramMethod("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text: `Выбран участник: ${participantSummary(target).name} (${participantSummary(target).username}).`
    });
    await telegramMethod("sendMessage", {
      chat_id: chatId,
      text: "Напиши причину компенсации одним сообщением (до 500 символов). Для отмены отправь /cancel."
    });
  } else if (action === "winner") {
    const userId = parts[2];
    if (await database.getWinner()) {
      throw new Error("Победитель уже выбран. Повторно выбрать победителя нельзя.");
    }
    const user = await database.getUser(userId);
    if (!user || !user.registered || user.blocked || (await database.getOrnaments(userId)).length === 0) {
      throw new Error("Этот участник не подходит для выбора победителя.");
    }
    if (!await database.setWinner(userId, Date.now())) {
      throw new Error("Победитель уже выбран. Повторно выбрать победителя нельзя.");
    }
    const deliveryError = await notifyWinner(userId);
    await telegramMethod("sendMessage", {
      chat_id: chatId,
      text: deliveryError
        ? `🏆 Победитель выбран: ${participantSummary(user).name}. Не удалось отправить ему личное сообщение: ${deliveryError}`
        : `🏆 Победитель выбран: ${participantSummary(user).name} (${user.username ? `@${user.username}` : "без username"}). Бот отправил ему личное сообщение.`,
      reply_markup: adminKeyboard()
    });
    void broadcastWinner(userId, user).catch((error) => {
      console.error("Winner broadcast failed:", error.message);
    });
  }
}

async function processMessage(message) {
  if (message.chat?.type !== "private" || !message.from) return;
  const telegramUser = message.from;
  const userId = String(telegramUser.id);
  const isAdmin = userId === ADMIN_ID;
  const text = typeof message.text === "string" ? message.text.trim() : "";

  if (message.successful_payment) {
    const payload = message.successful_payment.invoice_payload || "";
    const [, packId, uid] = payload.split(":");
    const pack = STARS_PACKS[packId];
    if (pack && uid) {
      const updated = await database.addPoints(uid, pack.points);
      await telegramMethod("sendMessage", {
        chat_id: message.chat.id,
        text: `⭐ Оплата прошла успешно! Тебе начислено +${pack.points} баллов (всего: ${updated?.points ?? 0}).`
      });
    }
    return;
  }

  if (isAdmin && adminBroadcastPending && (text || message.photo)) {
    adminBroadcastPending = false;
    if (text === "/cancel" || text === "Отмена") {
      await telegramMethod("sendMessage", { chat_id: message.chat.id, text: "Рассылка отменена.", reply_markup: adminKeyboard() });
      return;
    }
    const draft = {
      chatId: message.chat.id,
      text: message.photo ? "" : text,
      photoId: message.photo ? message.photo[message.photo.length - 1].file_id : null,
      caption: typeof message.caption === "string" ? message.caption : ""
    };
    adminBroadcastDraft = draft;
    try {
      if (draft.photoId) {
        await telegramMethod("sendPhoto", {
          chat_id: message.chat.id,
          photo: draft.photoId,
          ...(draft.caption ? { caption: draft.caption } : {})
        });
      } else {
        await telegramMethod("sendMessage", { chat_id: message.chat.id, text: draft.text });
      }
      const recipients = (await database.getAllActiveUserIds()).filter((id) => String(id) !== ADMIN_ID);
      await telegramMethod("sendMessage", {
        chat_id: message.chat.id,
        text: `Предпросмотр рассылки выше.\nПолучателей: ${recipients.length}\nОтправить всем?`,
        reply_markup: {
          inline_keyboard: [[
            { text: "✅ Подтвердить", callback_data: "adm:broadcast-confirm" },
            { text: "❌ Отменить", callback_data: "adm:broadcast-cancel" }
          ]]
        }
      });
    } catch (error) {
      if (adminBroadcastDraft === draft) adminBroadcastDraft = null;
      throw error;
    }
    return;
  }

  if (isAdmin && adminPromoPending && text) {
    adminPromoPending = false;
    if (text === "/cancel" || text === "Отмена") {
      await telegramMethod("sendMessage", { chat_id: message.chat.id, text: "Создание промокода отменено.", reply_markup: adminKeyboard() });
      return;
    }
    const parts = text.split(/\s+/);
    const code = parts[0];
    const pts = Number(parts[1]);
    if (!code || !Number.isFinite(pts) || pts <= 0) {
      await telegramMethod("sendMessage", {
        chat_id: message.chat.id,
        text: "Неверный формат. Нажми «🎟 Промокод» и введи: КОД БАЛЛЫ (например: NEWYEAR 50)",
        reply_markup: adminKeyboard()
      });
      return;
    }
    const created = await database.createPromo(code, pts, Date.now() + 60 * 60 * 1000);
    await telegramMethod("sendMessage", {
      chat_id: message.chat.id,
      text: `🎟 Промокод создан!\nКод: ${created.code}\nНаграда: +${created.points} баллов\nДействует: 1 час\n\nМожешь отправить его всем через «📢 Рассылка»!`,
      reply_markup: adminKeyboard()
    });
    return;
  }

  if (isAdmin && text === "🎟 Промокод") {
    adminPromoPending = true;
    await telegramMethod("sendMessage", {
      chat_id: message.chat.id,
      text: "Введи промокод и количество баллов через пробел (например: NEWYEAR 50). Он будет действовать 1 час (или /cancel):"
    });
    return;
  }

  if (isAdmin && text === "⏱ Активность") {
    const users = (await database.listUsers())
      .filter((u) => u.registered && !u.blocked)
      .sort((a, b) => (b.activity_ms_today || 0) - (a.activity_ms_today || 0));
    if (users.length === 0) {
      await telegramMethod("sendMessage", { chat_id: message.chat.id, text: "Пока нет активных участников.", reply_markup: adminKeyboard() });
      return;
    }
    const lines = users.slice(0, 30).map((u, i) => {
      const ms = u.activity_ms_today || 0;
      const mins = Math.floor(ms / 60000);
      const secs = Math.floor((ms % 60000) / 1000);
      const name = u.username ? `@${u.username}` : `${u.first_name || "Участник"}`.trim();
      return `${i + 1}. ${name} — ${mins} мин ${secs} сек (${u.points} б.)`;
    });
    await telegramMethod("sendMessage", {
      chat_id: message.chat.id,
      text: `⏱ Активность игроков сегодня:\n\n${lines.join("\n")}`,
      reply_markup: adminKeyboard()
    });
    return;
  }

  if (isAdmin && text === "⭐ Отзывы") {
    const reviews = await database.listReviews(15);
    if (reviews.length === 0) {
      await telegramMethod("sendMessage", { chat_id: message.chat.id, text: "⭐ Отзывов пока нет.", reply_markup: adminKeyboard() });
      return;
    }
    const body = reviews.map((r, i) => {
      const author = r.username ? `@${r.username}` : `${r.first_name || "Участник"} ${r.last_name || ""}`.trim();
      return `${i + 1}. ${author}:\n«${r.message}»`;
    }).join("\n\n");
    await telegramMethod("sendMessage", {
      chat_id: message.chat.id,
      text: `⭐ Последние отзывы:\n\n${body}`,
      reply_markup: adminKeyboard()
    });
    return;
  }

  if (isAdmin && text === "🔗 Ссылка для группы") {
    const username = await getBotUsername();
    await telegramMethod("sendMessage", {
      chat_id: message.chat.id,
      text: `🎄 Новогодний конкурс «Украшай Елку»!\n\nЗаходи в бота, наряжай свою ёлку, зарабатывай баллы и участвуй в розыгрыше:\n👉 https://t.me/${username}`,
      reply_markup: adminKeyboard()
    });
    return;
  }

  if (isAdmin && text === "📢 Рассылка") {
    if (adminBroadcastRunning) {
      await telegramMethod("sendMessage", { chat_id: message.chat.id, text: "Сейчас уже выполняется рассылка." });
      return;
    }
    if (adminBroadcastPending || adminBroadcastDraft) {
      await telegramMethod("sendMessage", {
        chat_id: message.chat.id,
        text: "Сначала закончи текущую рассылку: отправь текст или нажми «❌ Отменить»."
      });
      return;
    }
    adminBroadcastPending = true;
    await telegramMethod("sendMessage", {
      chat_id: message.chat.id,
      text: "Отправь текст объявления или фото с подписью для всех активных участников. Перед отправкой бот покажет предпросмотр и попросит подтверждение. Для отмены отправь /cancel."
    });
    return;
  }

  if (isAdmin && text === "📥 Экспорт CSV") {
    const rows = await database.listUsers();
    const header = "user_id,username,first_name,last_name,points,registered,blocked";
    const escapeCsv = (val) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const lines = rows.map((r) => [
      escapeCsv(r.user_id),
      escapeCsv(r.username || ""),
      escapeCsv(r.first_name || ""),
      escapeCsv(r.last_name || ""),
      r.points,
      r.registered ? 1 : 0,
      r.blocked ? 1 : 0
    ].join(","));
    const csv = "\uFEFF" + [header, ...lines].join("\n");
    const form = new FormData();
    form.append("chat_id", String(message.chat.id));
    form.append("document", new Blob([csv], { type: "text/csv;charset=utf-8" }), "participants.csv");
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendDocument`, { method: "POST", body: form });
    if (!res.ok) throw new Error(`sendDocument failed (${res.status})`);
    return;
  }

  if (!isAdmin && (text === "/profile" || text === "📊 Моя статистика")) {
    const u = await database.getUser(userId);
    if (!u || !u.registered) {
      await telegramMethod("sendMessage", { chat_id: message.chat.id, text: "Ты ещё не зарегистрирован. Нажми «ИГРАТЬ» в /start." });
      return;
    }
    const lb = await publicLeaderboard(userId);
    const leftMs = Math.max(0, u.deadline_at - Date.now());
    const hours = Math.floor(leftMs / (60 * 60 * 1000));
    const mins = Math.floor((leftMs % (60 * 60 * 1000)) / (60 * 1000));
    const referralCount = await database.getReferralCount(userId);
    await telegramMethod("sendMessage", {
      chat_id: message.chat.id,
      text: `📊 Твоя статистика:\nБаллы: ${u.points}\nМесто в рейтинге: ${lb.ownRank || "—"}\nОсталось времени: ${hours} ч ${mins} мин\n\n🎁 Рефералы:\nПриглашённых друзей: ${referralCount}\nЗа каждого нового зарегистрированного друга — +10 баллов.`,
      reply_markup: userKeyboard()
    });
    return;
  }

  if (!isAdmin && (text === "/top" || text === "🏆 Топ-5")) {
    const lb = await publicLeaderboard(userId);
    const top5 = lb.top.slice(0, 5);
    const body = top5.length
      ? top5.map((entry, idx) => `${idx + 1}. ${entry.username ? `@${entry.username}` : "Участник"} — ${entry.points} б.`).join("\n")
      : "Пока нет участников в рейтинге.";
    await telegramMethod("sendMessage", {
      chat_id: message.chat.id,
      text: `🏆 Топ-5 участников:\n${body}`,
      reply_markup: userKeyboard()
    });
    return;
  }

  if (!isAdmin && text === "📸 Моя ёлка") {
    const u = await database.getUser(userId);
    if (!u || !u.registered) {
      await telegramMethod("sendMessage", { chat_id: message.chat.id, text: "Сначала зарегистрируйся через кнопку «ИГРАТЬ» в /start." });
      return;
    }
    const ornaments = await database.getOrnaments(userId);
    const png = await renderTreePng(ornaments);
    const lb = await publicLeaderboard(userId);
    const caption = `🎄 Твоя ёлка, ${u.first_name}!\nБаллы: ${u.points} · Место: ${lb.ownRank || "—"}\nУкрашений: ${ornaments.length}/${MAX_ORNAMENTS}`;
    const form = new FormData();
    form.append("chat_id", String(message.chat.id));
    form.append("photo", new Blob([png], { type: "image/png" }), "my-tree.png");
    form.append("caption", caption);
    await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, { method: "POST", body: form });
    return;
  }

  if (!isAdmin && text === "🎯 Загадка дня") {
    const u = await database.getUser(userId);
    if (!u || !u.registered) {
      await telegramMethod("sendMessage", { chat_id: message.chat.id, text: "Сначала зарегистрируйся через кнопку «ИГРАТЬ» в /start." });
      return;
    }
    const riddle = getTodayRiddle();
    if (quizAnswered.get(userId) === riddle.day) {
      await telegramMethod("sendMessage", { chat_id: message.chat.id, text: "⏳ Ты уже отвечал на загадку сегодня! Приходи завтра." });
      return;
    }
    await telegramMethod("sendMessage", {
      chat_id: message.chat.id,
      text: `🎯 Загадка дня (+3 балла):\n\n${riddle.q}`,
      reply_markup: {
        inline_keyboard: [riddle.options.map((opt, idx) => ({ text: opt, callback_data: `quiz:${idx}` }))]
      }
    });
    return;
  }

  if (!isAdmin && reviewPending.has(userId) && text) {
    reviewPending.delete(userId);
    if (text === "/cancel" || text === "Отмена") {
      await telegramMethod("sendMessage", { chat_id: message.chat.id, text: "Отправка отзыва отменена.", reply_markup: userKeyboard() });
      return;
    }
    await database.addReview(userId, text.slice(0, 500), Date.now());
    await telegramMethod("sendMessage", {
      chat_id: message.chat.id,
      text: "💬 Спасибо за отзыв! Организатор сможет прочитать его.",
      reply_markup: userKeyboard()
    });
    return;
  }

  if (!isAdmin && text === "💬 Оставить отзыв") {
    reviewPending.add(userId);
    await telegramMethod("sendMessage", {
      chat_id: message.chat.id,
      text: "Напиши свой отзыв или пожелание о боте (или /cancel для отмены):"
    });
    return;
  }

  if (!isAdmin && text === "🎁 Пригласить друга") {
    const username = await getBotUsername();
    const link = `https://t.me/${username}?start=ref_${userId}`;
    const referralCount = await database.getReferralCount(userId);
    await telegramMethod("sendMessage", {
      chat_id: message.chat.id,
      text: `🎁 Твоя ссылка-приглашение:\n${link}\n\nУспешно приглашено друзей: ${referralCount}\nЗа каждого нового друга +10 баллов после его регистрации.`,
      reply_markup: userKeyboard()
    });
    return;
  }

  if (text.startsWith("/start")) {
    if (!isAdmin && !await database.getUser(userId) && !await database.isRegistrationOpen()) {
      await telegramMethod("sendMessage", {
        chat_id: message.chat.id,
        text: "Регистрация в новогоднем конкурсе уже закрыта."
      });
      return;
    }
    if (!isAdmin) {
      await database.getOrCreateUser(telegramUser, Date.now());
      const refMatch = text.match(/^\/start\s+ref_(\d+)/);
      if (refMatch) await database.setReferrer(userId, refMatch[1]);
    }
    const currentUser = await database.getUser(userId);
    if (currentUser?.blocked && !isAdmin) {
      await telegramMethod("sendMessage", {
        chat_id: message.chat.id,
        text: "Доступ к конкурсу ограничен администратором."
      });
      return;
    }

    const welcomeText = isAdmin
      ? "Привет! Это панель организатора новогоднего конкурса. Используй кнопки ниже."
      : currentUser?.registered
        ? `С возвращением, ${currentUser.first_name}! 👇 Нажми на кнопку ниже, чтобы открыть игру.`
        : "🎄 Добро пожаловать в «Украшай Елку»!\n\n👇 Нажми на кнопку «🎄 НАЖМИ, ЧТОБЫ ИГРАТЬ» прямо под этим сообщением, чтобы пройти быструю регистрацию и начать украшать ёлку!\n\nℹ️ Если игра открывается не сразу, подожди около 50 секунд и нажми кнопку ещё раз — сервер может просыпаться после простоя.\n\nЕсли появится белое окно с кнопкой «Visit Site» — нажми «Visit Site» один раз, и игра откроется.";

    if (!isAdmin) {
      await telegramMethod("sendMessage", {
        chat_id: message.chat.id,
        text: welcomeText,
        reply_markup: {
          inline_keyboard: [[{ text: "🎄 НАЖМИ, ЧТОБЫ ИГРАТЬ", web_app: { url: webAppUrl } }]]
        }
      });
      return;
    }

    await telegramMethod("sendMessage", {
      chat_id: message.chat.id,
      text: welcomeText,
      reply_markup: adminKeyboard()
    });
    return;
  }

  if (isAdmin && text === "📊 Статистика") {
    await sendStatsPage(message.chat.id);
    return;
  }
  if (isAdmin && text === "🎄 Все ёлки участников") {
    if (adminTreeDeliveryRunning) {
      await telegramMethod("sendMessage", { chat_id: message.chat.id, text: "Отправка ёлок уже выполняется." });
      return;
    }
    const users = await contestantTreesToReview();
    if (!users.length) {
      await telegramMethod("sendMessage", {
        chat_id: message.chat.id,
        text: "Пока нет оформленных ёлок участников для просмотра.",
        reply_markup: adminKeyboard()
      });
      return;
    }
    await telegramMethod("sendMessage", {
      chat_id: message.chat.id,
      text: `Отправить тебе все оформленные ёлки? Найдено: ${users.length}.\nБот будет присылать примерно по одной ёлке в секунду. На каждой будет кнопка выбора победителя.`,
      reply_markup: {
        inline_keyboard: [[
          { text: "✅ Отправить все", callback_data: "adm:trees-send" },
          { text: "Отмена", callback_data: "adm:trees-cancel" }
        ]]
      }
    });
    return;
  }
  if (isAdmin && text === "📩 Жалобы") {
    await sendComplaintsPage(message.chat.id);
    return;
  }
  if (isAdmin && text === "🎁 Компенсация баллов") {
    await database.getOrCreateUser(telegramUser, Date.now());
    await database.setPendingAction(userId, null);
    await sendCompensationPage(message.chat.id);
    return;
  }
  if (isAdmin && text === "🎓 Сертификат-превью") {
    const preview = await renderCertificate("Салиев Азатбек", { preview: true });
    await telegramPhoto(
      message.chat.id,
      preview,
      "🎄 Пробный сертификат для оценки дизайна. Массовую рассылку участникам пока не включал.",
      adminKeyboard()
    );
    return;
  }

  if (text === "/cancel") {
    await database.setPendingAction(userId, null);
    await telegramMethod("sendMessage", {
      chat_id: message.chat.id,
      text: "Отменил.",
      reply_markup: isAdmin ? adminKeyboard() : userKeyboard()
    });
    return;
  }

  const pendingAction = await database.getPendingAction(userId);
  if (isAdmin && pendingAction?.startsWith("compensation:reason:")) {
    const [, , targetId, requestId] = pendingAction.split(":");
    if (!/^\d+$/.test(targetId)) {
      await database.setPendingAction(userId, null);
      throw new Error("Не удалось определить участника. Начни компенсацию заново.");
    }
    if (!/^[\da-f-]{36}$/i.test(requestId || "")) {
      await database.setPendingAction(userId, null);
      throw new Error("Срок действия операции истёк. Начни компенсацию заново.");
    }
    if (!text || text.startsWith("/") || text.trim().length > 500) {
      await telegramMethod("sendMessage", {
        chat_id: message.chat.id,
        text: "Напиши причину компенсации обычным текстом до 500 символов или отправь /cancel."
      });
      return;
    }
    const reason = text.trim();
    const encodedReason = Buffer.from(reason, "utf8").toString("base64url");
    await database.setPendingAction(userId, `compensation:amount:${targetId}:${requestId}:${encodedReason}`, Date.now());
    await telegramMethod("sendMessage", {
      chat_id: message.chat.id,
      text: `Причина сохранена: «${reason}».\n\nСколько целых баллов начислить? Введи положительное число. Для отмены отправь /cancel.`
    });
    return;
  }

  if (isAdmin && pendingAction?.startsWith("compensation:amount:")) {
    const [, , targetId, requestId, encodedReason] = pendingAction.split(":");
    const amount = Number(text);
    if (!/^\d+$/.test(text) || !Number.isSafeInteger(amount) || amount <= 0) {
      await telegramMethod("sendMessage", {
        chat_id: message.chat.id,
        text: "Введи положительное целое число баллов или отправь /cancel."
      });
      return;
    }
    const reason = Buffer.from(encodedReason, "base64url").toString("utf8");
    let result;
    try {
      result = await database.grantCompensation({
        userId: targetId,
        adminUserId: userId,
        requestId,
        amount,
        reason,
        createdAt: Date.now()
      });
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      await telegramMethod("sendMessage", {
        chat_id: message.chat.id,
        text: "Слишком много баллов для этого участника. Введи меньшее положительное число или отправь /cancel."
      });
      return;
    }
    if (!result) {
      await database.setPendingAction(userId, null);
      await telegramMethod("sendMessage", {
        chat_id: message.chat.id,
        text: "Участник не найден. Компенсация не начислена.",
        reply_markup: adminKeyboard()
      });
      return;
    }
    await database.setPendingAction(userId, null);
    let deliveryText = result.duplicate
      ? "Повтор webhook обработан без повторного начисления."
      : "Участнику отправлено уведомление.";
    if (!result.duplicate) {
      try {
        await telegramMethod("sendMessage", {
          chat_id: targetId,
          text: `Организатор начислил тебе компенсацию: +${amount} баллов. Текущий баланс: ${result.points}.`
        });
      } catch (error) {
        deliveryText = `Не удалось отправить участнику уведомление: ${error.message}`;
        console.error(`Compensation notification failed for user ${targetId}:`, error.message);
      }
    }
    const target = await database.getUser(targetId);
    const summary = participantSummary(target);
    await telegramMethod("sendMessage", {
      chat_id: message.chat.id,
      text: `${result.duplicate ? "ℹ️ Компенсация уже была начислена." : "✅ Компенсация начислена."}\nУчастник: ${summary.name} (${summary.username})\nНачислено: +${amount} баллов\nБаланс: ${result.points}\nПричина: ${reason}\n${deliveryText}`,
      reply_markup: adminKeyboard()
    });
    return;
  }

  if (!isAdmin && text === "📝 Подать жалобу") {
    const user = await database.getOrCreateUser(telegramUser, Date.now());
    if (user.blocked) {
      await telegramMethod("sendMessage", {
        chat_id: message.chat.id,
        text: "Доступ к конкурсу ограничен администратором."
      });
      return;
    }
    await database.setPendingAction(userId, "complaint", Date.now());
    await telegramMethod("sendMessage", {
      chat_id: message.chat.id,
      text: "Напиши жалобу одним сообщением. Её увидит только организатор в разделе «Жалобы». Для отмены отправь /cancel.",
      reply_markup: { force_reply: true, input_field_placeholder: "Текст жалобы" }
    });
    return;
  }

  if (pendingAction === "complaint") {
    if (!text || text.startsWith("/")) {
      await telegramMethod("sendMessage", {
        chat_id: message.chat.id,
        text: "Отправь текст жалобы сообщением или /cancel для отмены."
      });
      return;
    }
    if (text.length > 1000) {
      await telegramMethod("sendMessage", {
        chat_id: message.chat.id,
        text: "Жалоба слишком длинная. Сократи её до 1000 символов и отправь ещё раз."
      });
      return;
    }
    await database.addComplaint(userId, text, Date.now());
    await database.setPendingAction(userId, null);
    await telegramMethod("sendMessage", {
      chat_id: message.chat.id,
      text: "Жалоба сохранена. Её увидит только организатор, когда откроет раздел «Жалобы».",
      reply_markup: userKeyboard()
    });
    return;
  }

  await telegramMethod("sendMessage", {
    chat_id: message.chat.id,
    text: isAdmin
      ? "Выбери действие кнопкой ниже."
      : "Нажми «ИГРАТЬ», чтобы открыть свою ёлку, или «Подать жалобу».",
    reply_markup: isAdmin ? adminKeyboard() : userKeyboard()
  });
}

app.get("/api/health", (_req, res) => res.json({
  ok: true,
  telegram: {
    tokenConfigured: Boolean(botToken),
    webhookConfigured
  }
}));

app.get("/api/cron/deadlines", async (req, res) => {
  const received = req.get("authorization") || "";
  const expected = `Bearer ${cronSecret || ""}`;
  if (!cronSecret || received.length !== expected.length
    || !crypto.timingSafeEqual(Buffer.from(received), Buffer.from(expected))) {
    return res.sendStatus(401);
  }
  try {
    res.json(await processDeadlineNotifications());
  } catch (error) {
    console.error("Deadline job failed:", error.message);
    res.status(500).json({ error: "DEADLINE_JOB_FAILED" });
  }
});

app.post("/api/me", async (req, res) => {
  const user = await authenticate(req, res);
  if (!user) return;
  const isAdmin = user.user_id === ADMIN_ID;
  if (!user.registered) {
    res.json({
      needsRegistration: !isAdmin,
      registrationOpen: await database.isRegistrationOpen(),
      isAdmin,
      user: { username: user.username }
    });
    return;
  }

  const ornaments = await database.getOrnaments(user.user_id);
  const winner = await database.getWinner();
  const leaderboard = isAdmin ? null : await publicLeaderboard(user.user_id);
  res.json({
    needsRegistration: false,
    isAdmin,
    user: {
      userId: user.user_id,
      username: user.username,
      firstName: user.first_name,
      lastName: user.last_name,
      garlandMode: user.garland_mode || "warm"
    },
    joinedAt: user.joined_at,
    deadlineAt: user.deadline_at,
    remainingMs: Math.max(0, user.deadline_at - Date.now()),
    points: user.points,
    activityMsToday: user.activity_ms_today,
    activityPointsToday: Math.floor((user.activity_ms_today - user.activity_remainder_ms) / ACTIVITY_INTERVAL_MS),
    activityCapMs: ACTIVITY_CAP_MS_PER_DAY,
    ornamentLimit: MAX_ORNAMENTS,
    ornaments,
    registrationOpen: await database.isRegistrationOpen(),
    ownRank: leaderboard?.ownRank || null,
    leaderboard,
    isWinner: winner?.userId === user.user_id,
    editable: !isAdmin && user.deadline_at > Date.now()
  });
});

app.get("/api/admin/overview", adminRoute("overview", async (_req, res) => {
  const users = (await database.listUsers()).filter((user) => user.user_id !== ADMIN_ID);
  const participants = users.filter((user) => user.registered);
  const today = new Date().toISOString().slice(0, 10);
  const certificates = (await database.listCertificateDeliveries("new-year-2027"))
    .reduce((counts, delivery) => {
      if (delivery.status === "sent") counts.sent += 1;
      if (delivery.status === "failed") counts.failed += 1;
      return counts;
    }, { sent: 0, failed: 0 });
  const winner = await database.getWinner();
  res.json({
    participants: participants.length,
    pendingRegistration: users.length - participants.length,
    activeToday: participants.filter(
      (user) => !user.blocked && user.activity_day === today && user.activity_ms_today > 0
    ).length,
    blocked: users.filter((user) => user.blocked).length,
    decorated: participants.filter((user) => user.ornament_count > 0).length,
    referrals: users.reduce((total, user) => total + (Number(user.referral_count) || 0), 0),
    certificates,
    openComplaints: await database.countOpenComplaints(),
    registrationOpen: await database.isRegistrationOpen(),
    winner: winner ? { userId: winner.userId, username: winner.username } : null
  });
}));

app.get("/api/admin/participants", adminRoute("participants", async (req, res) => {
  const query = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 80).toLocaleLowerCase("ru") : "";
  const requestedPage = Number(req.query.page);
  const page = Number.isSafeInteger(requestedPage) && requestedPage >= 0 ? requestedPage : 0;
  const pageSize = 10;
  const users = (await database.listUsers())
    .filter((user) => user.user_id !== ADMIN_ID)
    .filter((user) => {
      if (!query) return true;
      const haystack = [
        user.user_id,
        user.username,
        user.first_name,
        user.last_name
      ].filter(Boolean).join(" ").toLocaleLowerCase("ru");
      return haystack.includes(query);
    });
  const totalPages = Math.max(1, Math.ceil(users.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  res.json({
    page: safePage,
    pageSize,
    total: users.length,
    participants: users.slice(safePage * pageSize, (safePage + 1) * pageSize).map((user) => ({
      userId: user.user_id,
      username: user.username,
      firstName: user.first_name,
      lastName: user.last_name,
      points: user.points,
      registered: Boolean(user.registered),
      blocked: Boolean(user.blocked),
      ornamentCount: Number(user.ornament_count) || 0,
      referralCount: Number(user.referral_count) || 0
    }))
  });
}));

app.get("/api/admin/participants/:userId", adminRoute("participant details", async (req, res) => {
  if (!/^\d{1,20}$/.test(req.params.userId) || req.params.userId === ADMIN_ID) {
    return res.status(400).json({ error: "INVALID_PARTICIPANT", message: "Участник не найден." });
  }
  const user = await database.getUser(req.params.userId);
  if (!user) return res.status(404).json({ error: "NOT_FOUND", message: "Участник не найден." });
  const ornaments = await database.getOrnaments(user.user_id);
  res.json({
    participant: {
      userId: user.user_id,
      username: user.username,
      firstName: user.first_name,
      lastName: user.last_name,
      points: user.points,
      registered: Boolean(user.registered),
      blocked: Boolean(user.blocked),
      ornamentCount: ornaments.length,
      referralCount: await database.getReferralCount(user.user_id),
      joinedAt: user.joined_at,
      deadlineAt: user.deadline_at
    },
    isWinner: (await database.getWinner())?.userId === user.user_id
  });
}));

app.get("/api/admin/participants/:userId/tree.png", adminRoute("participant tree", async (req, res) => {
  if (!/^\d{1,20}$/.test(req.params.userId) || req.params.userId === ADMIN_ID) {
    return res.status(400).json({ error: "INVALID_PARTICIPANT", message: "Участник не найден." });
  }
  const user = await database.getUser(req.params.userId);
  if (!user) return res.status(404).json({ error: "NOT_FOUND", message: "Участник не найден." });
  const png = await renderTreePng(await database.getOrnaments(user.user_id));
  res.type("png").send(png);
}));

app.post("/api/admin/participants/:userId/block", adminRoute("participant blocking", async (req, res) => {
  if (!/^\d{1,20}$/.test(req.params.userId) || req.params.userId === ADMIN_ID) {
    return res.status(400).json({ error: "INVALID_PARTICIPANT", message: "Участник не найден." });
  }
  if (typeof req.body?.blocked !== "boolean") {
    return res.status(400).json({ error: "INVALID_BLOCK_STATE", message: "Укажи новое состояние блокировки." });
  }
  const user = await database.setBlocked(req.params.userId, req.body.blocked);
  if (!user) return res.status(404).json({ error: "NOT_FOUND", message: "Участник не найден." });
  res.json({ userId: user.user_id, blocked: Boolean(user.blocked) });
}));

app.post("/api/admin/participants/:userId/compensation", adminRoute("compensation", async (req, res, admin) => {
  if (!/^\d{1,20}$/.test(req.params.userId) || req.params.userId === ADMIN_ID) {
    return res.status(400).json({ error: "INVALID_PARTICIPANT", message: "Участник не найден." });
  }
  const { amount, reason, requestId } = req.body || {};
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 2147483647) {
    return res.status(400).json({ error: "INVALID_AMOUNT", message: "Количество баллов должно быть положительным целым числом." });
  }
  if (typeof reason !== "string" || !reason.trim() || reason.trim().length > 500) {
    return res.status(400).json({ error: "INVALID_REASON", message: "Укажи причину длиной до 500 символов." });
  }
  if (typeof requestId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) {
    return res.status(400).json({ error: "INVALID_REQUEST_ID", message: "Не удалось подтвердить запрос. Обнови страницу и попробуй снова." });
  }
  let result;
  try {
    result = await database.grantCompensation({
      userId: req.params.userId,
      adminUserId: admin.user_id,
      requestId,
      amount,
      reason: reason.trim(),
      createdAt: Date.now()
    });
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return res.status(400).json({ error: "POINTS_LIMIT", message: "Слишком много баллов для этого участника." });
  }
  if (!result) return res.status(404).json({ error: "NOT_FOUND", message: "Участник не найден." });
  let notificationSent = result.duplicate ? null : true;
  if (!result.duplicate) {
    try {
      await telegramMethod("sendMessage", {
        chat_id: req.params.userId,
        text: `Организатор начислил тебе компенсацию: +${amount} баллов. Текущий баланс: ${result.points}. Причина: ${reason.trim()}`
      });
    } catch (error) {
      notificationSent = false;
      console.error(`Compensation notification failed for user ${req.params.userId}:`, error.message);
    }
  }
  res.json({ points: result.points, duplicate: result.duplicate, notificationSent });
}));

app.get("/api/admin/complaints", adminRoute("complaints", async (req, res) => {
  const requestedPage = Number(req.query.page);
  const page = Number.isSafeInteger(requestedPage) && requestedPage >= 0 ? requestedPage : 0;
  const pageSize = COMPLAINTS_PAGE_SIZE;
  const total = await database.countOpenComplaints();
  const safePage = Math.min(page, Math.max(0, Math.ceil(total / pageSize) - 1));
  const complaints = await database.listOpenComplaints(pageSize, safePage * pageSize);
  res.json({ page: safePage, pageSize, total, complaints });
}));

app.post("/api/admin/complaints/:complaintId/resolve", adminRoute("complaint resolution", async (req, res, admin) => {
  if (!/^\d{1,12}$/.test(req.params.complaintId)) {
    return res.status(400).json({ error: "INVALID_COMPLAINT", message: "Жалоба не найдена." });
  }
  const resolved = await database.resolveComplaint(req.params.complaintId, Date.now(), admin.user_id);
  if (!resolved) return res.status(409).json({ error: "ALREADY_RESOLVED", message: "Жалоба уже закрыта или не найдена." });
  res.json({ resolved: true });
}));

app.post("/api/admin/promos", adminRoute("promo creation", async (req, res) => {
  const code = typeof req.body?.code === "string" ? req.body.code.trim().toUpperCase() : "";
  const points = req.body?.points;
  if (!/^[A-Z0-9_-]{3,32}$/.test(code)) {
    return res.status(400).json({ error: "INVALID_CODE", message: "Код: от 3 до 32 латинских букв, цифр, дефисов или подчёркиваний." });
  }
  if (!Number.isSafeInteger(points) || points <= 0 || points > 2147483647) {
    return res.status(400).json({ error: "INVALID_POINTS", message: "Награда должна быть положительным целым числом." });
  }
  const promo = await database.createPromoIfAbsent(code, points, Date.now() + 60 * 60 * 1000);
  if (!promo) {
    return res.status(409).json({ error: "CODE_EXISTS", message: "Такой промокод уже существует. Выбери другой код." });
  }
  res.status(201).json(promo);
}));

app.post("/api/admin/registration", adminRoute("registration state", async (req, res) => {
  if (typeof req.body?.open !== "boolean") {
    return res.status(400).json({ error: "INVALID_REGISTRATION_STATE", message: "Укажи, нужно ли открыть регистрацию." });
  }
  await database.setRegistrationOpen(req.body.open);
  res.json({ registrationOpen: await database.isRegistrationOpen() });
}));

app.get("/api/admin/winner-candidates", adminRoute("winner candidates", async (_req, res) => {
  const candidates = await contestantTreesToReview();
  res.json({
    winner: await database.getWinner(),
    candidates: candidates.map((user) => ({
      userId: user.user_id,
      username: user.username,
      firstName: user.first_name,
      lastName: user.last_name,
      points: user.points,
      ornamentCount: Number(user.ornament_count) || 0
    }))
  });
}));

app.post("/api/admin/winner", adminRoute("winner selection", async (req, res) => {
  const userId = typeof req.body?.userId === "string" ? req.body.userId : "";
  if (!/^\d{1,20}$/.test(userId) || userId === ADMIN_ID) {
    return res.status(400).json({ error: "INVALID_PARTICIPANT", message: "Нельзя выбрать этого участника." });
  }
  const user = await database.getUser(userId);
  if (!user || !user.registered || user.blocked || (await database.getOrnaments(userId)).length === 0) {
    return res.status(400).json({ error: "INELIGIBLE_WINNER", message: "Участник не подходит для выбора победителя." });
  }
  if (!await database.setWinner(userId, Date.now())) {
    return res.status(409).json({ error: "WINNER_ALREADY_SELECTED", message: "Победитель уже выбран. Повторно выбрать нельзя." });
  }
  const notificationError = await notifyWinner(userId);
  void broadcastWinner(userId, user).catch((error) => {
    console.error("Winner broadcast failed:", error.message);
  });
  res.status(201).json({
    selected: true,
    winner: { userId: user.user_id, username: user.username },
    notificationSent: !notificationError
  });
}));

const STARS_PACKS = {
  pack_50: { id: "pack_50", points: 50, stars: 5, label: "50 баллов" },
  pack_100: { id: "pack_100", points: 100, stars: 10, label: "100 баллов" },
  pack_200: { id: "pack_200", points: 200, stars: 15, label: "200 баллов" },
  pack_300: { id: "pack_300", points: 300, stars: 20, label: "300 баллов" },
  pack_500: { id: "pack_500", points: 500, stars: 30, label: "500 баллов" },
  pack_700: { id: "pack_700", points: 700, stars: 40, label: "700 баллов" },
  pack_1000: { id: "pack_1000", points: 1000, stars: 50, label: "1000 баллов" }
};

app.post("/api/stars/invoice", async (req, res) => {
  const user = await authenticate(req, res);
  if (!user) return;
  const pack = STARS_PACKS[req.body?.packId];
  if (!pack) return res.status(400).json({ error: "INVALID_PACK", message: "Пакет не найден." });
  try {
    const invoiceUrl = await telegramMethod("createInvoiceLink", {
      title: `Бустер: ${pack.label}`,
      description: `Мгновенное начисление ${pack.points} баллов в игре «Украшай Елку»`,
      payload: `stars:${pack.id}:${user.user_id}`,
      currency: "XTR",
      prices: [{ label: pack.label, amount: pack.stars }]
    });
    res.json({ invoiceUrl });
  } catch (error) {
    res.status(500).json({ error: "INVOICE_FAILED", message: error.message });
  }
});

app.post("/api/shop/buy", async (req, res) => {
  const user = await authenticate(req, res);
  if (!user) return;
  const item = SHOP_ITEMS[req.body?.itemId];
  if (!item) return res.status(400).json({ error: "INVALID_ITEM", message: "Товар не найден." });
  const result = await database.buyShopItem(user.user_id, item.id, item.price, item.type === "frame");
  if (!result.ok) {
    const msg = result.error === "NOT_ENOUGH_POINTS" ? "Недостаточно баллов!" : "Уже куплено или недоступно.";
    return res.status(400).json({ error: result.error, message: msg });
  }
  res.json({
    points: result.user.points,
    unlockedItems: result.unlocked,
    activeFrame: result.user.active_frame || null
  });
});

app.post("/api/shop/equip", async (req, res) => {
  const user = await authenticate(req, res);
  if (!user) return;
  const frameId = req.body?.frameId || null;
  const updated = await database.setActiveFrame(user.user_id, frameId);
  if (!updated) return res.status(400).json({ error: "NOT_OWNED", message: "Сначала купи эту рамку." });
  res.json({ activeFrame: updated.active_frame || null });
});

app.post("/api/casino/spin", async (req, res) => {
  const user = await authenticate(req, res);
  if (!user) return;
  if (!user.registered) return res.status(403).json({ error: "NOT_REGISTERED", message: "Сначала зарегистрируйся." });
  const bet = Number(req.body?.bet);
  if (![5, 10, 25, 50].includes(bet)) {
    return res.status(400).json({ error: "INVALID_BET", message: "Выбери ставку: 5, 10, 25 или 50." });
  }
  if (user.points < bet) {
    return res.status(400).json({ error: "NOT_ENOUGH_POINTS", message: "Недостаточно баллов для ставки!" });
  }
  const symbols = ["🎄", "⭐", "🎁", "❄️", "🔔"];
  const pick = () => symbols[Math.floor(Math.random() * symbols.length)];
  const reels = [pick(), pick(), pick()];
  let win = 0;
  if (reels[0] === reels[1] && reels[1] === reels[2]) {
    win = bet * 5;
  } else if (reels[0] === reels[1] || reels[1] === reels[2] || reels[0] === reels[2]) {
    win = bet * 2;
  }
  const net = win - bet;
  const updated = await database.addPoints(user.user_id, net);
  res.json({ reels, win, net, points: updated.points });
});

app.post("/api/promo/redeem", async (req, res) => {
  const user = await authenticate(req, res);
  if (!user) return;
  if (!user.registered) return res.status(403).json({ error: "NOT_REGISTERED", message: "Сначала зарегистрируйся." });
  const result = await database.redeemPromo(user.user_id, req.body?.code || "", Date.now());
  if (!result.ok) return res.status(400).json(result);
  res.json(result);
});

app.post("/api/snowflake/catch", async (req, res) => {
  const user = await authenticate(req, res);
  if (!user) return;
  if (!user.registered) return res.status(403).json({ error: "NOT_REGISTERED" });
  const updated = await database.addPoints(user.user_id, 2);
  res.json({ points: updated.points, added: 2 });
});

app.post("/api/wheel/spin", async (req, res) => {
  const user = await authenticate(req, res);
  if (!user) return;
  if (!user.registered) return res.status(403).json({ error: "NOT_REGISTERED", message: "Сначала зарегистрируйся." });
  const roll = Math.random() * 100;
  const prize = roll < 3 ? 50 : roll < 18 ? 10 : roll < 48 ? 5 : 1;
  const result = await database.claimDailyBonus(user.user_id, Date.now(), prize);
  res.json(result);
});

app.post("/api/daily-bonus", async (req, res) => {
  const user = await authenticate(req, res);
  if (!user) return;
  if (!user.registered) return res.status(403).json({ error: "NOT_REGISTERED", message: "Сначала зарегистрируйся." });
  const result = await database.claimDailyBonus(user.user_id, Date.now());
  res.json(result);
});

app.post("/api/register", async (req, res) => {
  const user = await authenticate(req, res);
  if (!user) return;
  if (user.user_id === ADMIN_ID) return res.status(400).json({ error: "ADMIN_ACCOUNT", message: "Аккаунт администратора не участвует в регистрации." });
  if (user.registered) return res.status(409).json({ error: "ALREADY_REGISTERED", message: "Ты уже зарегистрирован." });
  if (!await database.isRegistrationOpen()) return res.status(403).json({ error: "REGISTRATION_CLOSED", message: "Регистрация уже закрыта." });

  const firstName = validName(req.body.firstName);
  const lastName = validName(req.body.lastName);
  if (!firstName || !lastName) {
    return res.status(400).json({ error: "INVALID_NAME", message: "Введи имя и фамилию (до 60 символов каждое)." });
  }
  const registeredUser = await database.registerUser(user.user_id, firstName, lastName, Date.now(), CONTEST_DURATION_MS);
  await rewardReferrerFor(user.user_id);
  let keyboardError = null;
  try {
    await telegramMethod("sendMessage", {
      chat_id: user.user_id,
      text: `Регистрация готова, ${firstName}! У тебя 3 дня на свою ёлку. Нажми «ИГРАТЬ», чтобы начать.`,
      reply_markup: userKeyboard()
    });
  } catch (error) {
    keyboardError = error.message;
    console.error("Registration confirmation failed:", error.message);
  }
  res.status(201).json({
    registered: true,
    user: { firstName: registeredUser.first_name, lastName: registeredUser.last_name },
    deadlineAt: registeredUser.deadline_at,
    points: registeredUser.points,
    keyboardError
  });
});

app.post("/api/ornaments", async (req, res) => {
  const user = await authenticate(req, res);
  if (!user) return;
  if (user.user_id === ADMIN_ID) return res.status(403).json({ error: "ADMIN_CANNOT_PLAY", message: "Аккаунт организатора не участвует в игре." });
  if (!user.registered) return res.status(403).json({ error: "REGISTRATION_REQUIRED", message: "Сначала заполни форму регистрации." });
  if (user.deadline_at <= Date.now()) return res.status(409).json({ error: "TIME_EXPIRED", message: "Время украшать ёлку закончилось." });

  const { kind, x, y } = req.body;
  if (!ornamentKinds.has(kind) || !Number.isFinite(x) || !Number.isFinite(y) || !isTreePosition(x, y)) {
    return res.status(400).json({ error: "INVALID_ORNAMENT", message: "Выбери украшение и место на ёлке." });
  }
  if (SHOP_ITEMS[kind]) {
    const unlocked = JSON.parse(user.unlocked_items || "[]");
    if (!unlocked.includes(kind)) {
      return res.status(403).json({ error: "ITEM_LOCKED", message: `Сначала купи «${SHOP_ITEMS[kind].name}» в магазине!` });
    }
  }

  const ornament = await database.addOrnament({
    userId: user.user_id,
    kind,
    x,
    y,
    createdAt: Date.now(),
    limit: MAX_ORNAMENTS
  });
  if (!ornament) return res.status(409).json({ error: "ORNAMENT_LIMIT", message: `Можно разместить не больше ${MAX_ORNAMENTS} украшений.` });
  res.status(201).json({
    ornament,
    points: (await database.getUser(user.user_id)).points,
    ornamentCount: (await database.getOrnaments(user.user_id)).length
  });
});

app.delete("/api/ornaments/:ornamentId", async (req, res) => {
  const user = await authenticate(req, res);
  if (!user) return;
  if (user.user_id === ADMIN_ID || !user.registered) return res.status(403).json({ error: "NOT_ALLOWED", message: "Нельзя менять эту ёлку." });
  if (user.deadline_at <= Date.now()) return res.status(409).json({ error: "TIME_EXPIRED", message: "Время украшать ёлку закончилось." });
  if (!/^\d+$/.test(req.params.ornamentId)) return res.status(400).json({ error: "INVALID_ORNAMENT" });
  const removed = await database.removeOrnament(user.user_id, req.params.ornamentId);
  if (!removed) return res.status(404).json({ error: "ORNAMENT_NOT_FOUND", message: "Украшение не найдено на твоей ёлке." });
  res.json({
    points: (await database.getUser(user.user_id)).points,
    ornaments: await database.getOrnaments(user.user_id)
  });
});

app.post("/api/activity", async (req, res) => {
  const user = await authenticate(req, res);
  if (!user) return;
  if (user.user_id === ADMIN_ID || !user.registered) return res.status(403).json({ error: "NOT_ALLOWED", message: "Активность не засчитывается." });
  if (req.body.active === false) {
    await database.endActivity(user.user_id);
    return res.json({ points: user.points, activityMsToday: user.activity_ms_today, awarded: 0 });
  }
  if (req.body.active !== true) return res.status(400).json({ error: "INVALID_ACTIVITY_STATE" });
  if (user.deadline_at <= Date.now()) {
    await database.endActivity(user.user_id);
    return res.json({ points: user.points, activityMsToday: user.activity_ms_today, awarded: 0 });
  }
  const activity = await database.recordActivity(user.user_id, Date.now(), ACTIVITY_CAP_MS_PER_DAY, ACTIVITY_INTERVAL_MS);
  res.json({
    ...activity,
    activityCapMs: ACTIVITY_CAP_MS_PER_DAY,
    activityPointsToday: Math.floor((activity.activityMsToday - (await database.getUser(user.user_id)).activity_remainder_ms) / ACTIVITY_INTERVAL_MS),
    leaderboard: await publicLeaderboard(user.user_id)
  });
});

const GARLAND_MODES = new Set(["off", "warm", "rainbow", "twinkle"]);

app.post("/api/garland", async (req, res) => {
  const user = await authenticate(req, res);
  if (!user) return;
  if (user.user_id === ADMIN_ID || !user.registered) return res.status(403).json({ error: "NOT_ALLOWED" });
  const mode = String(req.body?.mode || "");
  if (!GARLAND_MODES.has(mode)) return res.status(400).json({ error: "INVALID_GARLAND_MODE" });
  await database.setGarlandMode(user.user_id, mode);
  res.json({ garlandMode: mode });
});

app.get("/api/tree/:targetUserId", async (req, res) => {
  const user = await authenticate(req, res);
  if (!user) return;
  const target = await database.getUser(req.params.targetUserId);
  if (!target || !target.registered || target.blocked || target.user_id === ADMIN_ID) {
    return res.status(404).json({ error: "TREE_NOT_FOUND", message: "Ёлка не найдена." });
  }
  res.json({
    userId: target.user_id,
    username: target.username ? `@${target.username}` : "Без username",
    points: target.points,
    garlandMode: target.garland_mode || "warm",
    ornaments: await database.getOrnaments(target.user_id),
    likesCount: await database.getTreeLikesCount(target.user_id),
    likedByMe: await database.hasLikedTree(user.user_id, target.user_id),
    isOwn: target.user_id === user.user_id
  });
});

app.post("/api/tree/:targetUserId/like", async (req, res) => {
  const user = await authenticate(req, res);
  if (!user) return;
  if (user.user_id === ADMIN_ID || !user.registered) return res.status(403).json({ error: "NOT_ALLOWED" });
  const target = await database.getUser(req.params.targetUserId);
  if (!target || !target.registered || target.blocked || target.user_id === ADMIN_ID) {
    return res.status(404).json({ error: "TREE_NOT_FOUND", message: "Ёлка не найдена." });
  }
  if (target.user_id === user.user_id) {
    return res.status(400).json({ error: "CANNOT_LIKE_OWN", message: "Свою ёлку лайкать нельзя." });
  }
  const result = await database.likeTree(user.user_id, target.user_id, Date.now());
  res.json({
    ...result,
    points: (await database.getUser(target.user_id)).points,
    leaderboard: await publicLeaderboard(user.user_id)
  });
});

app.post("/webhook", async (req, res) => {
  const receivedSecret = req.get("x-telegram-bot-api-secret-token") || "";
  if (receivedSecret.length !== webhookSecret.length
    || !crypto.timingSafeEqual(Buffer.from(receivedSecret), Buffer.from(webhookSecret))) {
    return res.sendStatus(401);
  }

  try {
    if (req.body.pre_checkout_query) {
      await telegramMethod("answerPreCheckoutQuery", {
        pre_checkout_query_id: req.body.pre_checkout_query.id,
        ok: true
      });
    }
    if (req.body.callback_query) {
      const callback = req.body.callback_query;
      await telegramMethod("answerCallbackQuery", { callback_query_id: callback.id });
      if (String(callback.from.id) !== ADMIN_ID || !callback.data?.startsWith("adm:")) return res.sendStatus(200);
      await handleAdminCallback(callback);
    } else if (req.body.message) {
      await processMessage(req.body.message);
    }
    res.sendStatus(200);
  } catch (error) {
    console.error("Webhook processing failed:", error.message);
    res.sendStatus(500);
  }
});

if (!process.env.VERCEL && process.env.NODE_ENV !== "test") {
app.listen(process.env.PORT || 3000, async () => {
  const port = process.env.PORT || 3000;
  console.log(`Server running on http://localhost:${port}`);
  if (!botToken) {
    console.error("BOT_TOKEN is missing. Mini App routes can run locally, but Telegram bot actions cannot work.");
    return;
  }
  try {
    try {
      await telegramMethod("setMyName", { name: "Украшай Елку" });
    } catch (error) {
      console.error("Bot display name setup failed:", error.message);
    }
    await telegramMethod("setWebhook", {
      url: `${publicBaseUrl}/webhook`,
      secret_token: webhookSecret,
      allowed_updates: ["message", "callback_query", "pre_checkout_query"]
    });
    webhookConfigured = true;
    console.log("Telegram webhook configured");
  } catch (error) {
    console.error("Webhook setup failed:", error.message);
  }

  setInterval(async () => {
    processDeadlineNotifications().catch((error) => console.error("Deadline job failed:", error.message));
  }, 5 * 60 * 1000);
});
}

export default app;
