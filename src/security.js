export function createUserRateLimiter({ limit, windowMs, maxUsers = 10000 }) {
  if (!Number.isSafeInteger(limit) || limit < 1
    || !Number.isSafeInteger(windowMs) || windowMs < 1
    || !Number.isSafeInteger(maxUsers) || maxUsers < 1) {
    throw new RangeError("Rate-limit settings must be positive safe integers");
  }

  const windows = new Map();
  return (userId, now = Date.now()) => {
    const key = String(userId);
    let window = windows.get(key);
    if (!window || window.resetAt <= now) {
      if (!window && windows.size >= maxUsers) {
        for (const [storedId, storedWindow] of windows) {
          if (storedWindow.resetAt <= now) windows.delete(storedId);
        }
      }
      if (!window && windows.size >= maxUsers) {
        return { allowed: false, retryAfterSeconds: Math.ceil(windowMs / 1000) };
      }
      window = { count: 0, resetAt: now + windowMs };
      windows.set(key, window);
    }

    if (window.count >= limit) {
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((window.resetAt - now) / 1000)) };
    }
    window.count += 1;
    return { allowed: true, retryAfterSeconds: 0 };
  };
}
