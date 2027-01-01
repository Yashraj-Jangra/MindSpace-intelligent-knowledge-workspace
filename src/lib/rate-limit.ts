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

// In-memory fallback sliding window cache
const memoryRateLimitCache = new Map<string, number[]>();

export async function checkRateLimit({
  identifier,
  limit = 60,
  windowSeconds = 60,
}: RateLimitOptions): Promise<RateLimitResult> {
  const now = Date.now();
  const windowMs = windowSeconds * 1000;
  const key = `ratelimit:${identifier}`;

  try {
    if (redis.status === "ready" || redis.status === "connect") {
      const pipeline = redis.pipeline();
      pipeline.zremrangebyscore(key, 0, now - windowMs);
      pipeline.zadd(key, now, `${now}-${Math.random()}`);
      pipeline.zcard(key);
      pipeline.expire(key, windowSeconds);

      const results = await pipeline.exec();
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
  let timestamps = memoryRateLimitCache.get(identifier) || [];
  timestamps = timestamps.filter((t) => t > now - windowMs);
  timestamps.push(now);
  memoryRateLimitCache.set(identifier, timestamps);

  // Periodic memory cleanup
  if (memoryRateLimitCache.size > 2000) {
    for (const [k, ts] of memoryRateLimitCache.entries()) {
      const active = ts.filter((t) => t > now - windowMs);
      if (active.length === 0) memoryRateLimitCache.delete(k);
      else memoryRateLimitCache.set(k, active);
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
