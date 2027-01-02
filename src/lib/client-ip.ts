import { getTrustedProxyHops } from "./forwarded-headers.mjs";

export { getTrustedProxyHops, normalizeForwardedHeaders } from "./forwarded-headers.mjs";

/**
 * Client IP for rate-limit keys.
 *
 * Forwarding headers are client-controlled unless something we trust sets them.
 * TRUSTED_PROXY_HOPS is the number of reverse proxies in front of the app that
 * append to (or overwrite) x-forwarded-for. Unset or 0 means direct access.
 *
 * Both entry points, server.ts (`npm run dev`) and scripts/start.mjs (`npm start`),
 * call normalizeForwardedHeaders(), so with direct access x-forwarded-for holds
 * only the socket peer address. Running `next start` by hand skips that step.
 */
export function getClientIp(req: Request): string {
  const hops = getTrustedProxyHops();
  const chain = (req.headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

  if (chain.length > 0) {
    // Count from the right: entries to the left of our proxies are client-supplied
    return chain[chain.length - Math.max(hops, 1)] ?? "unknown";
  }

  if (hops > 0) {
    const realIp = req.headers.get("x-real-ip")?.trim();
    if (realIp) return realIp;
  }

  return "unknown";
}
