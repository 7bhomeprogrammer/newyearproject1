import assert from "node:assert/strict";
import { test } from "node:test";
import { createUserRateLimiter } from "./security.js";

test("user rate limiter blocks excess requests and resets its window", () => {
  const allowRequest = createUserRateLimiter({ limit: 2, windowMs: 1000 });

  assert.equal(allowRequest("user-1", 100).allowed, true);
  assert.equal(allowRequest("user-1", 200).allowed, true);
  assert.deepEqual(allowRequest("user-1", 300), { allowed: false, retryAfterSeconds: 1 });
  assert.equal(allowRequest("user-1", 1100).allowed, true);
  assert.equal(allowRequest("user-2", 300).allowed, true);
});

test("user rate limiter bounds its state when many users send requests", () => {
  const allowRequest = createUserRateLimiter({ limit: 1, windowMs: 1000, maxUsers: 1 });

  assert.equal(allowRequest("user-1", 100).allowed, true);
  assert.deepEqual(allowRequest("user-2", 200), { allowed: false, retryAfterSeconds: 1 });
  assert.equal(allowRequest("user-2", 1100).allowed, true);
});
