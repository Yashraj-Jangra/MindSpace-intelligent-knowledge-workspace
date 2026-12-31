import { cookies } from "next/headers";
import { getUserById } from "./auth-storage";
import { COOKIE_NAME, verifySessionToken } from "./session-token";
import type { SessionUser } from "./session-token";

export { createSessionToken, verifySessionToken } from "./session-token";
export type { SessionUser } from "./session-token";

export async function getSessionFromCookie(): Promise<SessionUser | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE_NAME)?.value;
    if (!token) return null;
    const decoded = verifySessionToken(token);
    if (!decoded) return null;

    // Fetch fresh user data from DB/local store to prevent stale role values in JWT token
    const freshUser = await getUserById(decoded.id);
    if (!freshUser) {
      return decoded;
    }

    return {
      id: freshUser.id,
      email: freshUser.email,
      name: freshUser.name,
      role: freshUser.role,
      image: freshUser.image,
    };
  } catch (error) {
    return null;
  }
}

export async function setSessionCookie(token: string) {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60, // 7 days
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}
