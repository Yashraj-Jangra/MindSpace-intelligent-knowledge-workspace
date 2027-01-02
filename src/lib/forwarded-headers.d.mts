import type { IncomingHttpHeaders } from "node:http";

export function getTrustedProxyHops(): number;

export function normalizeForwardedHeaders(
  headers: IncomingHttpHeaders,
  remoteAddress: string | undefined,
): void;
