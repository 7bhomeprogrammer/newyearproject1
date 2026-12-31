import dotenv from "dotenv";
import { createDatabase } from "./database.js";
import { renderCertificate } from "./certificate.js";

dotenv.config({ path: ".env" });
dotenv.config({ path: "data/.env", override: false });

const EVENT_ID = "new-year-2027";
const EVENT_AT = Date.UTC(2026, 11, 31, 19, 0, 0);
const ADMIN_ID = process.env.ADMIN_ID;
const botToken = process.env.BOT_TOKEN;
if (!/^\d+$/.test(ADMIN_ID || "") || !botToken || !process.env.DATABASE_URL) {
  throw new Error("ADMIN_ID, BOT_TOKEN, and DATABASE_URL are required for certificate delivery.");
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function isNewYearInTashkent(date) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tashkent",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(date).map(({ type, value }) => [type, value]));
  return parts.year === "2027" && parts.month === "01" && parts.day === "01";
}

async function sendCertificate(user, isOrganizer = false) {
  const name = isOrganizer
    ? "Организатор конкурса"
    : [user.first_name, user.last_name].filter(Boolean).join(" ").trim()
    || (user.username ? `@${user.username}` : "Участник");
  const image = await renderCertificate(name, { role: isOrganizer ? "organizer" : "participant" });
  const form = new FormData();
  form.set("chat_id", String(user.user_id));
  form.set(
    "caption",
    isOrganizer
      ? "🎄 С Новым 2027 годом! Спасибо за организацию праздника и новогодней игры. Пусть этот год принесёт радость и удачу!"
      : "🎄 С Новым 2027 годом! Пусть этот год принесёт радость, удачу и исполнение желаний."
  );
  form.set("photo", new Blob([image], { type: "image/png" }), "new-year-certificate-2027.png");
  const response = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(20000)
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(result.description || `Telegram sendPhoto failed (${response.status})`);
}

let database;
try {
  database = await createDatabase();
  const remainingMs = EVENT_AT - Date.now();
  if (remainingMs > 0) await delay(remainingMs);
  if (!isNewYearInTashkent(new Date()) && process.env.CERTIFICATE_MANUAL !== "true") {
    console.log("The 2027 Tashkent New Year delivery window has passed; no certificates sent.");
  } else {
    const users = (await database.listUsers()).filter(
      (user) => user.user_id !== ADMIN_ID && user.registered && !user.blocked
    );
    const recipients = [
      ...users.map((user) => ({ user, isOrganizer: false })),
      { user: { user_id: ADMIN_ID }, isOrganizer: true }
    ];
    const delivered = new Set(
      (await database.listCertificateDeliveries(EVENT_ID))
        .filter((entry) => entry.status === "sent")
        .map((entry) => String(entry.user_id))
    );
    const pendingRecipients = recipients.filter(({ user }) => !delivered.has(String(user.user_id)));
    let sent = 0;
    let failed = 0;
    const failureReasons = new Map();
    for (let index = 0; index < pendingRecipients.length; index += 25) {
      const batch = pendingRecipients.slice(index, index + 25);
      const results = await Promise.all(batch.map(async ({ user, isOrganizer }) => {
        try {
          await sendCertificate(user, isOrganizer);
          await database.setCertificateDelivery(EVENT_ID, user.user_id, "sent", null, Date.now());
          return null;
        } catch (error) {
          await database.setCertificateDelivery(EVENT_ID, user.user_id, "failed", error.message.slice(0, 500), Date.now());
          return error.message.slice(0, 300);
        }
      }));
      const errors = results.filter(Boolean);
      sent += results.length - errors.length;
      failed += errors.length;
      for (const error of errors) failureReasons.set(error, (failureReasons.get(error) || 0) + 1);
      if (index + 25 < pendingRecipients.length) await delay(1100);
    }
    console.log(`New Year certificates: ${sent} sent, ${failed} failed, ${delivered.size} already sent (including organizer).`);
    if (failureReasons.size) {
      console.log(`Failure reasons: ${[...failureReasons].map(([reason, count]) => `${reason} (${count})`).join("; ")}`);
    }
    if (failed) process.exitCode = 1;
  }
} finally {
  if (database) await database.close();
}
