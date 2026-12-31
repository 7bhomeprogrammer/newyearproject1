import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { createDatabase } from "./database.js";

const tempDir = mkdtempSync(path.join(os.tmpdir(), "class-tree-"));
const database = createDatabase(path.join(tempDir, "test.sqlite"));
after(() => {
  database.close();
  rmSync(tempDir, { recursive: true, force: true });
});

test("registration starts the personal 72-hour timer and grants 20 points", () => {
  const firstSeen = database.getOrCreateUser({ id: 101, username: "first" }, 1000);
  assert.equal(firstSeen.registered, 0);

  const registered = database.registerUser(101, "First", "Player", 5000, 72 * 60 * 60 * 1000);
  const refreshed = database.getOrCreateUser({ id: 101, username: "updated" }, 9000);

  assert.equal(registered.registered, 1);
  assert.equal(registered.points, 20);
  assert.equal(registered.deadline_at, 5000 + 72 * 60 * 60 * 1000);
  assert.equal(refreshed.deadline_at, registered.deadline_at);
  assert.equal(refreshed.first_name, "First");
  assert.equal(refreshed.username, "updated");
});

test("adding and removing an ornament adds then removes its point", () => {
  database.getOrCreateUser({ id: 202, username: "decorator" }, 2000);
  database.registerUser(202, "Decor", "Player", 3000, 72 * 60 * 60 * 1000);

  const ornament = database.addOrnament({
    userId: 202,
    kind: "red-ball",
    x: 180,
    y: 180,
    createdAt: 4000,
    limit: 1
  });
  assert.equal(database.getUser(202).points, 21);
  assert.equal(database.addOrnament({
    userId: 202,
    kind: "gold-star",
    x: 180,
    y: 220,
    createdAt: 5000,
    limit: 1
  }), null);

  assert.equal(database.removeOrnament(202, ornament.id), true);
  assert.equal(database.removeOrnament(202, ornament.id), false);
  assert.equal(database.getUser(202).points, 20);
  assert.equal(database.getOrnaments(202).length, 0);
});

test("admin compensation atomically adds points and keeps its reason", () => {
  database.getOrCreateUser({ id: 252, username: "compensated" }, 2000);
  const registered = database.registerUser(252, "Compensated", "Player", 3000, 72 * 60 * 60 * 1000);
  const result = database.grantCompensation({
    userId: 252,
    adminUserId: "2084467093",
    requestId: "compensation-test-252",
    amount: 25,
    reason: "Points were lost during a service issue",
    createdAt: 4000
  });

  assert.equal(result.points, registered.points + 25);
  assert.equal(result.reason, "Points were lost during a service issue");
  assert.equal(result.amount, 25);
  assert.equal(result.duplicate, false);
  assert.ok(result.compensationId);
  assert.equal(database.getUser(252).points, 45);
  const retried = database.grantCompensation({
    userId: 252,
    adminUserId: "2084467093",
    requestId: "compensation-test-252",
    amount: 25,
    reason: "Points were lost during a service issue",
    createdAt: 4000
  });
  assert.equal(retried.duplicate, true);
  assert.equal(database.getUser(252).points, 45);
  assert.throws(() => database.grantCompensation({
    userId: 252,
    adminUserId: "2084467093",
    requestId: "compensation-test-invalid",
    amount: 0,
    reason: "Invalid amount",
    createdAt: 5000
  }), RangeError);
  assert.equal(database.getUser(252).points, 45);
});

test("activity earns one point per 15 active seconds and respects the daily cap", () => {
  database.getOrCreateUser({ id: 303, username: "active" }, 1000);
  database.registerUser(303, "Active", "Player", 1000, 72 * 60 * 60 * 1000);

  database.recordActivity(303, 1000, 30000, 15000);
  database.recordActivity(303, 6000, 30000, 15000);
  database.recordActivity(303, 11000, 30000, 15000);
  const firstPoint = database.recordActivity(303, 16000, 30000, 15000);
  assert.equal(firstPoint.awarded, 1);
  assert.equal(firstPoint.points, 21);

  database.recordActivity(303, 21000, 30000, 15000);
  database.recordActivity(303, 26000, 30000, 15000);
  const secondPoint = database.recordActivity(303, 31000, 30000, 15000);
  assert.equal(secondPoint.awarded, 1);
  assert.equal(secondPoint.activityMsToday, 30000);

  const capped = database.recordActivity(303, 36000, 30000, 15000);
  assert.equal(capped.awarded, 0);
  assert.equal(capped.points, 22);
});

test("complaints remain private database records until queried and can be resolved", () => {
  database.getOrCreateUser({ id: 404, username: "reporter" }, 1000);
  database.registerUser(404, "Report", "Writer", 2000, 72 * 60 * 60 * 1000);

  const complaint = database.addComplaint(404, "Please review this", 3000);
  assert.equal(database.countOpenComplaints(), 1);
  assert.equal(database.listOpenComplaints(10, 0)[0].message, "Please review this");
  assert.equal(database.resolveComplaint(complaint.id, 4000, "2084467093"), true);
  assert.equal(database.countOpenComplaints(), 0);
});

test("certificate delivery records distinguish retries from completed sends", () => {
  database.getOrCreateUser({ id: 505, username: "certificate-user" }, 1000);
  database.setCertificateDelivery("new-year-2027", 505, "failed", "temporary Telegram error", 2000);
  assert.deepEqual(database.listCertificateDeliveries("new-year-2027").map(({ user_id, status }) => ({ user_id, status })), [
    { user_id: "505", status: "failed" }
  ]);

  database.setCertificateDelivery("new-year-2027", 505, "sent", null, 3000);
  assert.deepEqual(database.listCertificateDeliveries("new-year-2027").map(({ user_id, status }) => ({ user_id, status })), [
    { user_id: "505", status: "sent" }
  ]);
});

test("winner selection is final and cannot be overwritten by a stale tree button", () => {
  database.getOrCreateUser({ id: 606, username: "winner-one" }, 1000);
  database.getOrCreateUser({ id: 607, username: "winner-two" }, 1000);

  assert.equal(database.setWinner(606, 2000), true);
  assert.equal(database.setWinner(607, 3000), false);
  assert.equal(database.getWinner().userId, "606");
});

test("referral awards ten points once only after the invited friend registers", () => {
  database.getOrCreateUser({ id: 707, username: "referrer" }, 1000);
  const referrer = database.registerUser(707, "Referrer", "Player", 2000, 72 * 60 * 60 * 1000);
  database.getOrCreateUser({ id: 708, username: "friend" }, 3000);

  assert.equal(database.setReferrer(707, 707), false);
  assert.equal(database.setReferrer(708, 707), true);
  assert.equal(database.getReferralCount(707), 0);
  assert.equal(database.rewardReferrerIfNeeded(708), null);

  database.registerUser(708, "Friend", "Player", 4000, 72 * 60 * 60 * 1000);
  assert.equal(database.rewardReferrerIfNeeded(708), "707");
  assert.equal(database.getUser(707).points, referrer.points + 10);
  assert.equal(database.rewardReferrerIfNeeded(708), null);
  assert.equal(database.getUser(707).points, referrer.points + 10);
  assert.equal(database.getReferralCount(707), 1);
  assert.equal(database.listUsers().find((user) => user.user_id === "707").referral_count, 1);
});

test("referrals cannot be created or paid for blocked accounts", () => {
  database.getOrCreateUser({ id: 709, username: "blocked-referrer" }, 1000);
  database.registerUser(709, "Blocked", "Referrer", 2000, 72 * 60 * 60 * 1000);
  database.setBlocked(709, true);
  database.getOrCreateUser({ id: 710, username: "referred-friend" }, 3000);
  assert.equal(database.setReferrer(710, 709), false);

  database.setBlocked(709, false);
  assert.equal(database.setReferrer(710, 709), true);
  database.registerUser(710, "Referred", "Friend", 4000, 72 * 60 * 60 * 1000);
  database.setBlocked(709, true);
  assert.equal(database.rewardReferrerIfNeeded(710), null);
  assert.equal(database.getUser(709).points, 20);
  database.setBlocked(709, false);
  assert.equal(database.rewardReferrerIfNeeded(710), "709");
  assert.equal(database.getUser(709).points, 30);
});
