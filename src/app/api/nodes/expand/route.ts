import { NextResponse } from 'next/server';
import { generateObject } from 'ai';
import { openai } from '@ai-sdk/openai';
import { AiGraphResponseSchema, AiGraphResponse } from '@/lib/schemas/graph';
import { transformAiResponseToReactFlow, MindSpaceNodeData } from '@/lib/graph/transformer';
import { calculateElkLayout } from '@/lib/graph/layout';
import { prisma } from '@/lib/db';
import { dispatchWebhookEvent } from '@/lib/webhooks/dispatcher';
import { NodeType } from '@prisma/client';
import { getSessionFromCookie } from '@/lib/session';
import { checkRateLimit, rateLimitResponse, RATE_LIMITS } from '@/lib/rate-limit';

export async function POST(req: Request) {
  try {
    const session = await getSessionFromCookie();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const userId = session.id;

    // Per-user AI rate limit, before any OpenAI call
    const rateLimit = await checkRateLimit({
      identifier: RATE_LIMITS.expandUser.identifier(userId),
      limit: RATE_LIMITS.expandUser.limit,
      windowSeconds: RATE_LIMITS.expandUser.windowSeconds,
    });
    if (!rateLimit.success) {
      return rateLimitResponse(rateLimit, 'Rate limit exceeded for AI requests. Please wait a moment.');
    }

    const { canvasId, nodeId, label, markdown } = await req.json();

    if (!nodeId || !label) {
      return NextResponse.json({ error: 'nodeId and label are required' }, { status: 400 });
    }

    let aiGraph: AiGraphResponse;

    try {
      if (!process.env.OPENAI_API_KEY || process.env.OPENAI_API_KEY.includes('your-openai-api-key')) {
        throw new Error('No valid OpenAI API key configured');
      }

      // Generate Sub-Topics using OpenAI Vercel AI SDK
      const { object } = await generateObject({
        model: openai('gpt-4o-mini'),
        schema: AiGraphResponseSchema,
        prompt: `You are expanding a specific topic in a MindSpace visual map.
Parent Node Topic: "${label}"
Parent Node Details: "${markdown || ''}"

Generate 3 to 5 logical sub-topic nodes that expand deeply into this parent concept.
Set the parentId of sub-nodes to "root-node". Connect them to root-node.`,
      });
      aiGraph = object;
    } catch (aiErr) {
      console.warn('[AI Expand Fallback]: Generating fallback sub-topic nodes.', (aiErr as Error).message);
      // Smart Fallback Sub-Topic Generator
      aiGraph = {
        title: `Expansion: ${label}`,
        nodes: [
          {
            tempId: 'root-node',
            label: label,
            summary: markdown || `Deep dive into ${label}`,
            type: 'CONCEPT',
            colorHint: '#FF3D00',
          },
          {
            tempId: 'sub-1',
            label: `${label} Overview`,
            summary: `Fundamental principles, background context, and core definitions for ${label}.`,
            type: 'CONCEPT',
            colorHint: '#3B82F6',
            parentId: 'root-node',
          },
          {
            tempId: 'sub-2',
            label: `Key Components & Specs`,
            summary: `Detailed breakdown of architecture, technical specifications, and design patterns.`,
            type: 'TEXT_NOTE',
            colorHint: '#10B981',
            parentId: 'root-node',
          },
          {
            tempId: 'sub-3',
            label: `Execution & Milestones`,
            summary: `Step-by-step implementation plan, task list, and key delivery dates.`,
            type: 'CONCEPT',
            colorHint: '#F59E0B',
            parentId: 'root-node',
          },
          {
            tempId: 'sub-4',
            label: `Edge Cases & Optimization`,
            summary: `Performance tuning, error resilience, fallback strategies, and edge case handling.`,
            type: 'TEXT_NOTE',
            colorHint: '#8B5CF6',
            parentId: 'root-node',
          },
        ],
        edges: [
          { sourceTempId: 'root-node', targetTempId: 'sub-1', label: 'includes', relation: 'includes' },
          { sourceTempId: 'root-node', targetTempId: 'sub-2', label: 'requires', relation: 'requires' },
          { sourceTempId: 'root-node', targetTempId: 'sub-3', label: 'executes', relation: 'executes' },
          { sourceTempId: 'root-node', targetTempId: 'sub-4', label: 'optimizes', relation: 'optimizes' },
        ],
      };
    }

    const { nodes: newNodes, edges: newEdges } = transformAiResponseToReactFlow(aiGraph);

    // Update parent relation to target nodeId
    const updatedNodes = newNodes.map((n) => ({
      ...n,
      id: `${nodeId}-${n.id}`,
      data: { ...n.data, parentId: nodeId },
    }));

    const updatedEdges = newEdges.map((e) => ({
      ...e,
      id: `${nodeId}-${e.id}`,
      source: e.source === 'root-node' ? nodeId : `${nodeId}-${e.source}`,
      target: e.target === 'root-node' ? nodeId : `${nodeId}-${e.target}`,
    }));

    const positionedNodes = await calculateElkLayout(updatedNodes, updatedEdges, 'RIGHT');

    // Persist new sub-nodes in Database if DB is available
    if (canvasId) {
      try {
        await prisma.$transaction(async (tx) => {
          for (const node of positionedNodes) {
            const data = node.data as MindSpaceNodeData;
            const nodeType = (data.type as NodeType) || NodeType.CONCEPT;

            await tx.node.create({
              data: {
                id: node.id,
                canvasId,
                parentId: nodeId,
                type: nodeType,
                label: data.label || 'Sub Node',
                markdown: data.markdown || '',
                positionX: node.position.x + 300,
                positionY: node.position.y,
                color: data.color || '#FF3D00',
              },
            });
          }

          for (const edge of updatedEdges) {
            await tx.edge.create({
              data: {
                id: edge.id,
                canvasId,
                sourceId: edge.source,
                targetId: edge.target,
                label: edge.label as string | undefined,
              },
            });
          }
        });

        await dispatchWebhookEvent(userId, 'node.created', {
          canvasId,
          parentNodeId: nodeId,
          expandedNodeCount: positionedNodes.length,
        });
      } catch (dbErr) {
        console.warn('[DB Persist Fallback]: Node expansion output returned directly.', (dbErr as Error).message);
      }
    }

    return NextResponse.json({
      nodes: positionedNodes,
      edges: updatedEdges,
    });
  } catch (error) {
    console.error('[API /nodes/expand Error]:', error);
    return NextResponse.json(
      { error: 'Failed to expand node topic', details: (error as Error).message },
      { status: 500 }
    );
  }
}
