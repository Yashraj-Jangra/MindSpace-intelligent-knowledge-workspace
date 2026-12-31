import { NextResponse } from "next/server";
import { generateObject } from "ai";
import { openai } from "@ai-sdk/openai";
import { AiGraphResponseSchema, AiGraphResponse } from "@/lib/schemas/graph";
import {
  transformAiResponseToReactFlow,
  MindSpaceNodeData,
} from "@/lib/graph/transformer";
import { calculateElkLayout } from "@/lib/graph/layout";
import { prisma } from "@/lib/db";
import { dispatchWebhookEvent } from "@/lib/webhooks/dispatcher";
import { NodeType } from "@prisma/client";
import { getSessionFromCookie } from "@/lib/session";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(req: Request) {
  try {
    const session = await getSessionFromCookie();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.id;

    // Rate Limiting (15 requests per minute for AI graph generation)
    const rateLimit = await checkRateLimit({
      identifier: `generate:${userId}`,
      limit: 15,
      windowSeconds: 60,
    });
    if (!rateLimit.success) {
      return NextResponse.json(
        {
          error: "Rate limit exceeded for AI generation. Please wait a moment.",
        },
        { status: 429 },
      );
    }
    const { prompt, canvasId } = await req.json();

    if (!prompt || typeof prompt !== "string") {
      return NextResponse.json(
        { error: "Prompt text is required" },
        { status: 400 },
      );
    }

    let aiGraph: AiGraphResponse;

    try {
      if (
        !process.env.OPENAI_API_KEY ||
        process.env.OPENAI_API_KEY.includes("your-openai-api-key")
      ) {
        throw new Error("No valid OpenAI API key configured");
      }

      // Generate Structured Graph using OpenAI Vercel AI SDK
      const { object } = await generateObject({
        model: openai("gpt-4o-mini"),
        schema: AiGraphResponseSchema,
        prompt: `You are an expert mind-mapping and knowledge structuring assistant.
Analyze the following text input and generate an interconnected visual node graph.
Break down key concepts, sub-topics, text notes, and deadlines into distinct nodes with semantic relationships.

User Input:
"${prompt}"`,
      });
      aiGraph = object;
    } catch (aiErr) {
      console.warn(
        "[AI Generate Fallback]: Generating fallback graph nodes.",
        (aiErr as Error).message,
      );
      aiGraph = {
        title: prompt.slice(0, 30) || "Visual Graph Map",
        nodes: [
          {
            tempId: "root-1",
            label: prompt.length > 35 ? `${prompt.slice(0, 35)}...` : prompt,
            summary: prompt,
            type: "CONCEPT",
            colorHint: "#FF3D00",
          },
          {
            tempId: "node-2",
            label: "Core Architecture",
            summary:
              "High-level system design, data flow, and fundamental components.",
            type: "CONCEPT",
            colorHint: "#3B82F6",
            parentId: "root-1",
          },
          {
            tempId: "node-3",
            label: "Implementation Tasks",
            summary:
              "Actionable steps, technical prerequisites, and dev deliverables.",
            type: "CONCEPT",
            colorHint: "#10B981",
            parentId: "root-1",
          },
          {
            tempId: "node-4",
            label: "Research & Notes",
            summary:
              "Contextual references, API documentation, and key notes.",
            type: "TEXT_NOTE",
            colorHint: "#F59E0B",
            parentId: "node-2",
          },
        ],
        edges: [
          { sourceTempId: "root-1", targetTempId: "node-2", label: "defines", relation: "defines" },
          { sourceTempId: "root-1", targetTempId: "node-3", label: "requires", relation: "requires" },
          { sourceTempId: "node-2", targetTempId: "node-4", label: "references", relation: "references" },
        ],
      };
    }

    // Transform AI JSON into React Flow Nodes and Edges
    const { nodes: rawNodes, edges: rawEdges } =
      transformAiResponseToReactFlow(aiGraph);

    // Compute Auto-Layout Positioning using ELK.js
    const positionedNodes = await calculateElkLayout(
      rawNodes,
      rawEdges,
      "RIGHT",
    );

    let targetCanvasId =
      canvasId || `canvas_${Math.random().toString(36).slice(2, 10)}`;

    // Try DB persistence if available
    try {
      let dbUser = await prisma.user.findUnique({ where: { id: userId } });

      if (!dbUser) {
        dbUser = await prisma.user.create({
          data: {
            id: userId,
            email: `${userId}@mindspace.local`,
            name: "MindSpace User",
          },
        });
      }

      if (!canvasId) {
        const newCanvas = await prisma.canvas.create({
          data: {
            userId: dbUser.id,
            title: aiGraph.title || "Untitled MindSpace Map",
          },
        });
        targetCanvasId = newCanvas.id;
      }

      await prisma.$transaction(async (tx) => {
        for (const node of positionedNodes) {
          const data = node.data as MindSpaceNodeData;
          const nodeType = (data.type as NodeType) || NodeType.CONCEPT;
          const reminderDate = data.reminderAt
            ? new Date(data.reminderAt)
            : null;

          await tx.node.create({
            data: {
              id: node.id,
              canvasId: targetCanvasId,
              parentId: data.parentId,
              type: nodeType,
              label: data.label || "Node",
              markdown: data.markdown || "",
              positionX: node.position.x,
              positionY: node.position.y,
              color: data.color || "#FF3D00",
              reminderAt: reminderDate,
            },
          });
        }

        for (const edge of rawEdges) {
          await tx.edge.create({
            data: {
              id: edge.id,
              canvasId: targetCanvasId,
              sourceId: edge.source,
              targetId: edge.target,
              label: edge.label as string | undefined,
            },
          });
        }
      });

      await dispatchWebhookEvent(dbUser.id, "canvas.updated", {
        canvasId: targetCanvasId,
        nodeCount: positionedNodes.length,
        edgeCount: rawEdges.length,
      });
    } catch (dbErr) {
      console.warn(
        "[DB Persist Fallback]: Graph generated directly.",
        (dbErr as Error).message,
      );
    }

    return NextResponse.json({
      canvasId: targetCanvasId,
      title: aiGraph.title,
      nodes: positionedNodes,
      edges: rawEdges,
    });
  } catch (error) {
    console.error("[API /generate Error]:", error);
    return NextResponse.json(
      {
        error: "Failed to generate visual graph",
        details: (error as Error).message,
      },
      { status: 500 },
    );
  }
}
