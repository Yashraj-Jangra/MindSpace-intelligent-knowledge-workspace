// Kept free of Next.js imports so server.ts can use it too.
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.BETTER_AUTH_SECRET || "mindspace_local_dev_key";
export const COOKIE_NAME = "mindspace_session";

export interface SessionUser {
  id: string;
  email: string;
  name?: string | null;
  role: "USER" | "ADMIN";
  image?: string | null;
}

export function createSessionToken(user: SessionUser): string {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      image: user.image,
    },
    JWT_SECRET,
    { expiresIn: "7d" },
  );
}

export function verifySessionToken(token: string): SessionUser | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as SessionUser;
    return decoded;
  } catch (error) {
    return null;
  }
}
