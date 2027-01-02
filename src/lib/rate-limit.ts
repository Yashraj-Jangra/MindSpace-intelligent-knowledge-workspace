import { NextResponse } from "next/server";
import { redis } from "./redis";

interface RateLimitOptions {
  identifier: string;
  limit?: number;
  windowSeconds?: number;
}

interface RateLimitResult {
  success: boolean;
  limit: number;
  remaining: number;
  resetSeconds: number;
}

// In-memory fallback sliding window cache. Each entry keeps its own window so
// that cleanup triggered by a short-window request cannot erase a long-window counter.
const memoryRateLimitCache = new Map<string, { timestamps: number[]; windowMs: number }>();

// Longest a request waits on Redis before using the in-memory limiter
const REDIS_TIMEOUT_MS = 500;

let redisConnecting: Promise<void> | null = null;

function withTimeout<T>(promise: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Redis timed out")), REDIS_TIMEOUT_MS);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

const isRedisReady = () => redis.status === "ready";

// The shared client is lazy, so the limiter has to start the connection itself.
// It only does so when REDIS_URL is configured.
async function ensureRedisReady(): Promise<boolean> {
  if (isRedisReady()) return true;
  if (redis.status === "wait" && process.env.REDIS_URL) {
    redisConnecting = redis.connect();
  }
  if (redisConnecting) {
    // Connection errors are already logged by the client's "error" listener
    await withTimeout(redisConnecting).catch(() => {});
  }
  return isRedisReady();
}

export async function checkRateLimit({
  identifier,
  limit = 60,
  windowSeconds = 60,
}: RateLimitOptions): Promise<RateLimitResult> {
  const now = Date.now();
  const windowMs = windowSeconds * 1000;
  const key = `ratelimit:${identifier}`;

  try {
    if (await ensureRedisReady()) {
      const pipeline = redis.pipeline();
      pipeline.zremrangebyscore(key, 0, now - windowMs);
      pipeline.zadd(key, now, `${now}-${Math.random()}`);
      pipeline.zcard(key);
      pipeline.expire(key, windowSeconds);

      const results = await withTimeout(pipeline.exec());
      const count = (results?.[2]?.[1] as number) || 1;

      return {
        success: count <= limit,
        limit,
        remaining: Math.max(0, limit - count),
        resetSeconds: windowSeconds,
      };
    }
  } catch (redisErr) {
    console.warn(
      "[Rate Limit Redis Warning]: Falling back to in-memory limiter:",
      (redisErr as Error).message,
    );
  }

  // Local in-memory sliding window fallback
  const timestamps = (memoryRateLimitCache.get(identifier)?.timestamps ?? []).filter(
    (t) => t > now - windowMs,
  );
  timestamps.push(now);
  memoryRateLimitCache.set(identifier, { timestamps, windowMs });

  // Periodic memory cleanup, judging each entry by its own window
  if (memoryRateLimitCache.size > 2000) {
    for (const [k, entry] of memoryRateLimitCache.entries()) {
      const active = entry.timestamps.filter((t) => t > now - entry.windowMs);
      if (active.length === 0) memoryRateLimitCache.delete(k);
      else memoryRateLimitCache.set(k, { timestamps: active, windowMs: entry.windowMs });
    }
  }

  const count = timestamps.length;
  return {
    success: count <= limit,
    limit,
    remaining: Math.max(0, limit - count),
    resetSeconds: windowSeconds,
  };
}

// Limits for the protected routes. Numbers are proposals; tune them here.
export const RATE_LIMITS = {
  loginIp: { identifier: (ip: string) => `login:ip:${ip}`, limit: 5, windowSeconds: 60 },
  loginEmail: { identifier: (email: string) => `login:email:${email}`, limit: 10, windowSeconds: 15 * 60 },
  registerIp: { identifier: (ip: string) => `register:ip:${ip}`, limit: 5, windowSeconds: 60 * 60 },
  copilotUser: { identifier: (userId: string) => `copilot:${userId}`, limit: 15, windowSeconds: 60 },
  expandUser: { identifier: (userId: string) => `expand:${userId}`, limit: 15, windowSeconds: 60 },
  ragIp: { identifier: (ip: string) => `rag:ip:${ip}`, limit: 15, windowSeconds: 60 },
} as const;

// 429 response with Retry-After, using the same message style as the generate route.
export function rateLimitResponse(result: RateLimitResult, message: string): NextResponse {
  return NextResponse.json(
    { error: message },
    {
      status: 429,
      headers: { "Retry-After": String(result.resetSeconds) },
    },
  );
}
