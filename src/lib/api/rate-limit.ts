import { isIP } from "node:net";
import { ApiError } from "./errors.ts";

// Only enable behind a proxy that overwrites X-Real-IP and prevents direct access.
export function clientKey(request: Request) {
  if (process.env.TRUST_PROXY !== "true") return "local";
  const ip = request.headers.get("x-real-ip")?.trim() ?? "";
  if (ip.includes("%") || !isIP(ip)) throw new ApiError("FORBIDDEN");
  return isIP(ip) === 6 ? new URL("http://[" + ip + "]").hostname : ip;
}

export function createRateLimit(
  limit: number,
  windowMs: number,
  capacity = 10000,
) {
  const buckets = new Map<string, { count: number; expires: number }>();
  function consume(key: string, now = Date.now()) {
    // Fixed windows expire in insertion order.
    for (const [id, bucket] of buckets) {
      if (bucket.expires > now) break;
      buckets.delete(id);
    }
    const bucket = buckets.get(key);
    if (!bucket && buckets.size < capacity) {
      buckets.set(key, { count: 1, expires: now + windowMs });
      return;
    }
    if (bucket && bucket.count < limit) {
      bucket.count++;
      return;
    }
    const expires =
      bucket?.expires ??
      buckets.values().next().value?.expires ??
      now + windowMs;
    throw new ApiError("RATE_LIMIT_EXCEEDED", {
      retryAfter: Math.max(1, Math.ceil((expires - now) / 1000)),
    });
  }
  // Reserve an attempt before asynchronous verification so parallel requests count.
  return Object.assign(consume, {
    reset: (key: string) => buckets.delete(key),
    reserve(key: string) {
      consume(key);
      const bucket = buckets.get(key)!;
      return () => {
        if (buckets.get(key) === bucket && --bucket.count === 0)
          buckets.delete(key);
      };
    },
  });
}
