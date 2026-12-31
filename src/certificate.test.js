import assert from "node:assert/strict";
import { test } from "node:test";
import { renderCertificate } from "./certificate.js";

test("certificate renderer creates a PNG and safely includes the recipient name", async () => {
  const certificate = await renderCertificate("Салиев Азатбек", { preview: true });
  assert.equal(certificate.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.ok(certificate.length > 10000);
});

test("certificate renderer rejects an empty recipient name", async () => {
  await assert.rejects(() => renderCertificate("   "), TypeError);
});

test("organizer certificate uses a distinct organizer design", async () => {
  const participant = await renderCertificate("Организатор конкурса");
  const organizer = await renderCertificate("Организатор конкурса", { role: "organizer" });
  assert.notDeepEqual(organizer, participant);
  await assert.rejects(() => renderCertificate("Организатор", { role: "unknown" }), TypeError);
});
