import { getCanvasById } from "./canvas-storage";
import { COOKIE_NAME, verifySessionToken } from "./session-token";

export async function ownsCanvas(userId: string, canvasId: string): Promise<boolean> {
  const canvas = await getCanvasById(canvasId);
  return canvas?.userId === userId;
}

/** Reads the signed session from a raw Cookie header, for use outside Next.js requests. */
export function getUserIdFromCookieHeader(header: string | undefined): string | null {
  const prefix = `${COOKIE_NAME}=`;
  const cookie = header?.split(";").map((part) => part.trim()).find((part) => part.startsWith(prefix));
  return cookie ? (verifySessionToken(cookie.slice(prefix.length))?.id ?? null) : null;
}
