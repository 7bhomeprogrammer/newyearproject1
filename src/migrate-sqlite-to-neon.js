import dotenv from "dotenv";
import { existsSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Pool } from "@neondatabase/serverless";
import { createNeonDatabase } from "./database-neon.js";
import { createSqliteDatabase } from "./database.js";

dotenv.config({ path: path.resolve(".env") });
dotenv.config({ path: path.resolve("data/.env"), override: false });

const sourcePath = path.resolve(process.env.DATABASE_PATH || "data/class-tree.sqlite");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required to migrate to Neon.");
if (!existsSync(sourcePath)) throw new Error(`SQLite database not found: ${sourcePath}`);

const local = createSqliteDatabase(sourcePath);
local.close();
const source = new DatabaseSync(sourcePath, { readOnly: true });
const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
let client;
const tables = [
  ["users", ["user_id", "username", "first_name", "last_name", "joined_at", "deadline_at", "blocked", "points", "registered", "activity_day", "activity_ms_today", "activity_remainder_ms", "activity_last_at", "garland_mode", "daily_bonus_at", "notified_24h", "notified_1h", "referred_by", "referral_rewarded", "unlocked_items", "active_frame"]],
  ["ornaments", ["id", "user_id", "kind", "x", "y", "created_at"]],
  ["complaints", ["id", "user_id", "message", "created_at", "status", "resolved_at", "resolved_by"]],
  ["pending_actions", ["user_id", "action", "created_at"]],
  ["settings", ["key", "value"]],
  ["tree_likes", ["from_user_id", "to_user_id", "created_at"]],
  ["reviews", ["id", "user_id", "message", "created_at"]],
  ["promo_codes", ["code", "points", "expires_at"]],
  ["promo_redemptions", ["code", "user_id", "redeemed_at"]],
  ["compensations", ["id", "user_id", "admin_user_id", "request_id", "amount", "reason", "created_at"]],
  ["certificate_deliveries", ["event_id", "user_id", "status", "error", "updated_at"]]
];

try {
  const target = await createNeonDatabase(process.env.DATABASE_URL);
  await target.close();
  client = await pool.connect();
  await client.query("BEGIN");
  for (const [table, columns] of tables) {
    const rows = source.prepare(`SELECT ${columns.join(", ")} FROM ${table}`).all();
    const placeholders = columns.map((_, index) => `$${index + 1}`).join(", ");
    const statement = `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`;
    for (const row of rows) await client.query(statement, columns.map((column) => row[column]));
    console.log(`Copied ${rows.length} ${table} rows.`);
  }
  for (const table of ["ornaments", "complaints", "reviews", "compensations"]) {
    await client.query(
      `SELECT setval(pg_get_serial_sequence('${table}', 'id'), COALESCE((SELECT MAX(id) FROM ${table}), 1), EXISTS (SELECT 1 FROM ${table}))`
    );
  }
  await client.query("COMMIT");
  console.log("SQLite data migration complete. Source file was left unchanged.");
} catch (error) {
  if (client) await client.query("ROLLBACK");
  throw error;
} finally {
  client?.release();
  source.close();
  await pool.end();
}
