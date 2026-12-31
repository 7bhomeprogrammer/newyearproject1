import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, test } from "node:test";

process.env.NODE_ENV = "test";
process.env.ADMIN_ID = "900000001";
process.env.BOT_TOKEN = "123456:test-admin-panel-token";
process.env.DATABASE_URL = "";
process.env.DATABASE_PATH = ":memory:";

const nativeFetch = globalThis.fetch.bind(globalThis);
let telegramSendCount = 0;
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input.url;
  if (url.startsWith("https://api.telegram.org/")) {
    telegramSendCount += 1;
    return new Response(JSON.stringify({ ok: true, result: { message_id: telegramSendCount } }), {
      status: 200,
      headers: { "content-type": "application/json" }
    });
  }
  return nativeFetch(input, init);
};

const { default: app } = await import("./server.js");
const server = app.listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const baseUrl = `http://127.0.0.1:${server.address().port}`;

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
  globalThis.fetch = nativeFetch;
});

function signedInitData(userId) {
  const authDate = String(Math.floor(Date.now() / 1000));
  const user = JSON.stringify({ id: userId, first_name: "Test" });
  const dataCheckString = [["auth_date", authDate], ["user", user]]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(process.env.BOT_TOKEN).digest();
  const hash = crypto.createHmac("sha256", secret).update(dataCheckString).digest("hex");
  return new URLSearchParams({ auth_date: authDate, user, hash }).toString();
}

test("admin Mini App routes reject unsigned and non-admin requests", async () => {
  const unsigned = await fetch(`${baseUrl}/api/admin/overview`);
  assert.equal(unsigned.status, 401);

  const nonAdmin = await fetch(`${baseUrl}/api/admin/overview`, {
    headers: { "x-telegram-init-data": signedInitData(900000002) }
  });
  assert.equal(nonAdmin.status, 403);
  assert.equal(nonAdmin.headers.get("cache-control"), "no-store");
});

test("admin Mini App routes accept the configured organizer", async () => {
  const response = await fetch(`${baseUrl}/api/admin/overview`, {
    headers: { "x-telegram-init-data": signedInitData(900000001) }
  });
  assert.equal(response.status, 200);
  const overview = await response.json();
  assert.equal(overview.participants, 0);
  assert.equal(typeof overview.registrationOpen, "boolean");

  const promoResponse = await fetch(`${baseUrl}/api/admin/promos`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-telegram-init-data": signedInitData(900000001)
    },
    body: JSON.stringify({ code: "ADMIN_TEST", points: 15 })
  });
  assert.equal(promoResponse.status, 201);
  const promo = await promoResponse.json();
  assert.equal(promo.code, "ADMIN_TEST");
  assert.equal(promo.points, 15);

  const duplicateResponse = await fetch(`${baseUrl}/api/admin/promos`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-telegram-init-data": signedInitData(900000001)
    },
    body: JSON.stringify({ code: "ADMIN_TEST", points: 99 })
  });
  assert.equal(duplicateResponse.status, 409);
});

test("admin compensation retries do not award points or send notifications twice", async () => {
  const userId = 900000003;
  const userSession = signedInitData(userId);
  const profileResponse = await fetch(`${baseUrl}/api/me`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-telegram-init-data": userSession
    },
    body: "{}"
  });
  assert.equal(profileResponse.status, 200);
  assert.equal((await profileResponse.json()).points, 20);

  const requestId = crypto.randomUUID();
  const grantCompensation = () => fetch(`${baseUrl}/api/admin/participants/${userId}/compensation`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-telegram-init-data": signedInitData(900000001)
    },
    body: JSON.stringify({ amount: 5, reason: "Test", requestId })
  });
  const first = await grantCompensation();
  assert.equal(first.status, 200);
  assert.deepEqual(await first.json(), { points: 25, duplicate: false, notificationSent: true });
  const sentAfterFirst = telegramSendCount;

  const retry = await grantCompensation();
  assert.equal(retry.status, 200);
  assert.deepEqual(await retry.json(), { points: 25, duplicate: true, notificationSent: null });
  assert.equal(telegramSendCount, sentAfterFirst);
});
