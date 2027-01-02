/** User-facing message for a failed API response, with retry guidance on 429. */
export async function describeApiError(res: Response, fallback: string): Promise<string> {
  const body: { error?: unknown } | null = await res.json().catch(() => null);
  const message = typeof body?.error === "string" ? body.error : fallback;

  const retryAfter = Number(res.headers.get("Retry-After"));
  if (res.status !== 429 || !(retryAfter > 0)) return message;

  const wait =
    retryAfter < 60 ? `${retryAfter} seconds` : `${Math.ceil(retryAfter / 60)} minute(s)`;
  return `${message} Try again in ${wait}.`;
}
