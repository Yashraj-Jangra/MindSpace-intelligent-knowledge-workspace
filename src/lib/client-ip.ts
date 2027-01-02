import type { IncomingHttpHeaders } from "node:http";

/**
 * Client IP for rate-limit keys.
 *
 * Forwarding headers are client-controlled unless something we trust sets them.
 * TRUSTED_PROXY_HOPS is the number of reverse proxies in front of the app that
 * append to (or overwrite) x-forwarded-for. Unset or 0 means direct access.
 *
 * - The custom server (server.ts) calls normalizeForwardedHeaders(), so with
 *   direct access x-forwarded-for holds only the socket peer address.
 * - `next start` has no such hook and needs a trusted ingress that sets the header.
 */
export function getTrustedProxyHops(): number {
  const hops = Number(process.env.TRUSTED_PROXY_HOPS);
  return Number.isInteger(hops) && hops > 0 ? hops : 0;
}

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

/** With no trusted proxy, replace client-supplied headers with the socket peer address. */
export function normalizeForwardedHeaders(
  headers: IncomingHttpHeaders,
  remoteAddress: string | undefined,
): void {
  if (getTrustedProxyHops() > 0) return;

  delete headers["x-real-ip"];
  if (remoteAddress) headers["x-forwarded-for"] = remoteAddress;
  else delete headers["x-forwarded-for"];
}
