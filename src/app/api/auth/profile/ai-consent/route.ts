import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { getSessionFromCookie } from '@/lib/session';

const consentSchema = z.object({
  aiEnabled: z.boolean(),
}).strict();

export async function GET() {
  try {
    const session = await getSessionFromCookie();

    if (!session) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.id },
      select: { aiEnabled: true },
    });

    if (!user) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      );
    }

    return NextResponse.json(user);
  } catch {
    return NextResponse.json(
      { error: 'Failed to load AI consent' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await getSessionFromCookie();

    if (!session) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => null);
    const result = consentSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: 'Invalid consent value' },
        { status: 400 }
      );
    }

    const user = await prisma.user.update({
      where: { id: session.id },
      data: { aiEnabled: result.data.aiEnabled },
      select: { aiEnabled: true },
    });

    return NextResponse.json(user);
  } catch {
    return NextResponse.json(
      { error: 'Failed to update AI consent' },
      { status: 500 }
    );
  }
}