import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { findUserByEmail, createUser } from '@/lib/auth-storage';
import { createSessionToken, setSessionCookie } from '@/lib/session';
import { checkRateLimit, rateLimitResponse, RATE_LIMITS } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/client-ip';

export async function POST(req: Request) {
  try {
    // Per-IP brute-force guard, before any body parsing or password hashing
    const ipLimit = await checkRateLimit({
      identifier: RATE_LIMITS.loginIp.identifier(getClientIp(req)),
      limit: RATE_LIMITS.loginIp.limit,
      windowSeconds: RATE_LIMITS.loginIp.windowSeconds,
    });
    if (!ipLimit.success) {
      return rateLimitResponse(ipLimit, 'Too many login attempts. Please try again later.');
    }

    const { email, password } = await req.json();

    if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
      return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Per-email guard against credential stuffing across many IPs.
    // Same generic message as the IP limit, so it never reveals whether the account exists.
    const emailLimit = await checkRateLimit({
      identifier: RATE_LIMITS.loginEmail.identifier(normalizedEmail),
      limit: RATE_LIMITS.loginEmail.limit,
      windowSeconds: RATE_LIMITS.loginEmail.windowSeconds,
    });
    if (!emailLimit.success) {
      return rateLimitResponse(emailLimit, 'Too many login attempts. Please try again later.');
    }

    // Find User by email strictly (no dynamic creation on login)
    const user = await findUserByEmail(normalizedEmail);

    if (!user) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    // Verify password with bcryptjs (no test accounts bypass or blank password OAuth fallback)
    if (!user.passwordHash) {
      return NextResponse.json(
        { error: 'This account was created using Google. Please click "Continue with Google" to log in.' },
        { status: 400 }
      );
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);

    if (!isPasswordValid) {
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
    }

    const sessionUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      image: user.image,
    };

    // Create session JWT token and set HTTP-only cookie
    const token = createSessionToken(sessionUser);
    await setSessionCookie(token);

    return NextResponse.json({
      success: true,
      user: sessionUser,
    });
  } catch (error) {
    console.error('[API /auth/login Error]:', error);
    return NextResponse.json(
      { error: 'Login failed', details: (error as Error).message },
      { status: 500 }
    );
  }
}
