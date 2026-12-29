import dotenv from "dotenv";
import path from "node:path";

dotenv.config({ path: path.resolve(".env") });
dotenv.config({ path: path.resolve("data/.env"), override: false });

const { BOT_TOKEN: token, PUBLIC_BASE_URL: baseUrl, WEB_APP_URL: webAppUrl, WEBHOOK_SECRET: secret } = process.env;
if (!token || !baseUrl || !webAppUrl || !secret) {
  throw new Error("Set BOT_TOKEN, PUBLIC_BASE_URL, WEB_APP_URL, and WEBHOOK_SECRET before configuring Telegram.");
}
if (!/^[A-Za-z0-9_-]{1,256}$/.test(secret)) {
  throw new Error("WEBHOOK_SECRET must contain 1-256 letters, numbers, underscores, or hyphens.");
}

async function telegram(method, body) {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(`Telegram ${method} failed: ${result.description || response.status}`);
}

await telegram("setMyName", { name: "Украшай Елку" });
await telegram("setWebhook", {
  url: `${baseUrl.replace(/\/+$/, "")}/webhook`,
  secret_token: secret,
  allowed_updates: ["message", "callback_query", "pre_checkout_query"]
});
console.log("Telegram bot name and webhook configured.");
