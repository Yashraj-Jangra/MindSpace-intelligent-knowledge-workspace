import { NextResponse } from 'next/server';
import { getNoteById, updateNote } from '@/lib/notes-storage';
import { generateObject } from 'ai';
import { getGeminiModel } from '@/lib/gemini';
import { AiGraphResponseSchema } from '@/lib/schemas/graph';
import { transformAiResponseToReactFlow } from '@/lib/graph/transformer';
import { calculateElkLayout } from '@/lib/graph/layout';
import { prisma } from '@/lib/db';
import { getSessionFromCookie } from '@/lib/session';
import { getOwnedNote } from '@/lib/note-access';
import { getSystemSetting } from '@/lib/settings';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {

  try {
    const session = await getSessionFromCookie();
    const { id } = await params;

    const note = await getOwnedNote(session, id, getNoteById);

    if (note instanceof Response) {
      return note;
    }

    // Check global AI availability
    const globalAiEnabled = await getSystemSetting('AI_ENABLED');

    if (globalAiEnabled !== 'true') {
      return NextResponse.json(
        { error: 'AI features are disabled' },
        { status: 403 }
      );
    }

    // Check individual user consent
    const user = await prisma.user.findUnique({
      where: { id: note.userId },
      select: { aiEnabled: true },
    });

    if (!user?.aiEnabled) {
      return NextResponse.json(
        { error: 'AI consent is required' },
        { status: 403 }
      );
    }

    const model = await getGeminiModel();

    if (!model) {
      return NextResponse.json(
        { error: 'Gemini is not configured' },
        { status: 503 }
      );
    }

    // Generate Mind Map from Note Title & Content
    const { object: aiGraph } = await generateObject({
      model,
      schema: AiGraphResponseSchema,
      prompt: `You are a visual note converter.
Convert the following note into a visual mind map node graph.
Note Title: "${note.title}"
Note Content: "${note.content}"`,
    });

    const { nodes: rawNodes, edges: rawEdges } = transformAiResponseToReactFlow(aiGraph);
    const positionedNodes = await calculateElkLayout(rawNodes, rawEdges, 'RIGHT');

    let canvasId = note.canvasId;
    try {
      const newCanvas = await prisma.canvas.create({
        data: {
          userId: note.userId,
          title: `Map: ${note.title}`,
        },
      });
      canvasId = newCanvas.id;
      await updateNote(note.id, { canvasId: newCanvas.id });
    } catch (dbErr) {
      console.warn('[DB Warning]: Unable to persist canvas to database, returning graph payload.');
    }

    return NextResponse.json({
      canvasId: canvasId || `canvas_${note.id}`,
      title: `Map: ${note.title}`,
      nodes: positionedNodes,
      edges: rawEdges,
    });
  } catch (error) {
    console.error('[API /convert-canvas Error]:', error);
    return NextResponse.json(
      { error: 'Failed to convert note to mind map', details: (error as Error).message },
      { status: 500 }
    );
  }
}
