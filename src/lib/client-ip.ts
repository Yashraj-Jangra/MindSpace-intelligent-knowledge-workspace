/**
 * Best-effort client IP for rate-limit keys.
 *
 * x-forwarded-for is only trustworthy when a reverse proxy sets or overwrites it.
 * Without a trusted proxy a client can send its own value and dodge per-IP limits,
 * so per-IP limits are a speed bump, not a hard guarantee.
 * Requests with no proxy headers all share the "unknown" key, which fails safe.
 */
export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }

  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  return "unknown";
}
