// Plain ESM so that both server.ts and scripts/start.mjs (run by node) can use it.

/** Number of trusted reverse proxies in front of the app. 0 means direct access. */
export function getTrustedProxyHops() {
  const hops = Number(process.env.TRUSTED_PROXY_HOPS);
  return Number.isInteger(hops) && hops > 0 ? hops : 0;
}

/** With no trusted proxy, replace client-supplied headers with the socket peer address. */
export function normalizeForwardedHeaders(headers, remoteAddress) {
  if (getTrustedProxyHops() > 0) return;

  delete headers["x-real-ip"];
  if (remoteAddress) headers["x-forwarded-for"] = remoteAddress;
  else delete headers["x-forwarded-for"];
}
