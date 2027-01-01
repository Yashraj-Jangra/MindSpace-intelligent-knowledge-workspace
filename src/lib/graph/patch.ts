import type { Edge, Node } from "@xyflow/react";
import { z } from "zod";
import type { MindSpaceNodeData } from "./transformer";

export type CanvasNode = Node<MindSpaceNodeData>;

export interface CanvasDocument {
  title: string;
  nodes: CanvasNode[];
  edges: Edge[];
}

const NodeDataSchema = z.object({
  label: z.string(),
  markdown: z.string(),
  type: z.enum(["CONCEPT", "TEXT_NOTE", "WEB_CLIP", "DOCUMENT", "REMINDER_NODE"]),
  color: z.string(),
  reminderAt: z.string().nullable(),
  parentId: z.string().nullable(),
});

const SavedNodeSchema = z.object({
  id: z.string().min(1),
  type: z.string(),
  position: z.object({ x: z.number(), y: z.number() }),
  width: z.number().nullable(),
  height: z.number().nullable(),
  data: NodeDataSchema,
});

const SavedEdgeSchema = z.object({
  id: z.string().min(1),
  source: z.string().min(1),
  target: z.string().min(1),
  label: z.string(),
  animated: z.boolean(),
  type: z.string(),
});

export const CanvasPatchSchema = z.object({
  title: z.string().optional(),
  addedNodes: z.array(SavedNodeSchema),
  changedNodes: z.array(
    SavedNodeSchema.partial().extend({
      id: z.string().min(1),
      data: NodeDataSchema.partial().optional(),
    }),
  ),
  removedNodes: z.array(z.string()),
  edges: z.array(SavedEdgeSchema),
  removedEdges: z.array(z.string()),
});

export type SavedNode = z.infer<typeof SavedNodeSchema>;
export type SavedEdge = z.infer<typeof SavedEdgeSchema>;
export type CanvasPatch = z.infer<typeof CanvasPatchSchema>;

/** The parts of a node that are stored and shared, without selection or callbacks. */
export function toSavedNode({ id, type, position, width, height, data }: CanvasNode): SavedNode {
  return {
    id,
    type: type ?? "conceptNode",
    position: { x: position.x, y: position.y },
    width: width ?? null,
    height: height ?? null,
    data: {
      label: data.label ?? "",
      markdown: data.markdown ?? "",
      type: data.type ?? "CONCEPT",
      color: data.color ?? "#FF3D00",
      reminderAt: data.reminderAt ?? null,
      parentId: data.parentId ?? null,
    },
  };
}

export function toSavedEdge({ id, source, target, label, animated, type }: Edge): SavedEdge {
  return {
    id,
    source,
    target,
    label: typeof label === "string" ? label : "",
    animated: animated ?? false,
    type: type ?? "smoothstep",
  };
}

function changedFields<T extends object>(before: T, after: T): Partial<T> {
  const changed: Partial<T> = {};
  for (const key of Object.keys(after) as (keyof T)[]) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) changed[key] = after[key];
  }
  return changed;
}

/** Describes how to turn `before` into `after`, or returns null when they match. */
export function diffCanvas(before: CanvasDocument, after: CanvasDocument): CanvasPatch | null {
  const patch: CanvasPatch = {
    addedNodes: [],
    changedNodes: [],
    removedNodes: [],
    edges: [],
    removedEdges: [],
  };
  if (before.title !== after.title) patch.title = after.title;

  const oldNodes = new Map(before.nodes.map((node) => [node.id, node]));
  for (const node of after.nodes) {
    const old = oldNodes.get(node.id);
    oldNodes.delete(node.id);
    if (old === node) continue;
    const saved = toSavedNode(node);
    if (!old) {
      patch.addedNodes.push(saved);
      continue;
    }
    const savedOld = toSavedNode(old);
    const { data: _data, ...fields } = changedFields(savedOld, saved);
    const data = changedFields(savedOld.data, saved.data);
    const dataChanged = Object.keys(data).length > 0;
    if (dataChanged || Object.keys(fields).length > 0) {
      patch.changedNodes.push({ ...fields, id: node.id, ...(dataChanged ? { data } : {}) });
    }
  }
  patch.removedNodes = [...oldNodes.keys()];

  const oldEdges = new Map(before.edges.map((edge) => [edge.id, edge]));
  for (const edge of after.edges) {
    const old = oldEdges.get(edge.id);
    oldEdges.delete(edge.id);
    if (old === edge) continue;
    const saved = toSavedEdge(edge);
    if (!old || Object.keys(changedFields(toSavedEdge(old), saved)).length > 0) patch.edges.push(saved);
  }
  patch.removedEdges = [...oldEdges.keys()];

  const isEmpty =
    patch.title === undefined &&
    [patch.addedNodes, patch.changedNodes, patch.removedNodes, patch.edges, patch.removedEdges].every(
      (list) => list.length === 0,
    );
  return isEmpty ? null : patch;
}

function mergeNode(node: CanvasNode, change: CanvasPatch["changedNodes"][number]): CanvasNode {
  const { data, width, height, ...fields } = change;
  return {
    ...node,
    ...fields,
    ...(width !== undefined ? { width: width ?? undefined } : {}),
    ...(height !== undefined ? { height: height ?? undefined } : {}),
    data: { ...node.data, ...data, parentId: (data?.parentId === undefined ? node.data.parentId : data.parentId) ?? undefined },
  };
}

function fromSavedNode(node: SavedNode): CanvasNode {
  return {
    ...node,
    width: node.width ?? undefined,
    height: node.height ?? undefined,
    data: { ...node.data, parentId: node.data.parentId ?? undefined },
  };
}

export function patchNodes(nodes: CanvasNode[], patch: CanvasPatch): CanvasNode[] {
  const removed = new Set(patch.removedNodes);
  const changes = new Map(
    [...patch.addedNodes, ...patch.changedNodes].map((change) => [change.id, change]),
  );
  const existing = new Set(nodes.map((node) => node.id));
  return [
    ...nodes
      .filter((node) => !removed.has(node.id))
      .map((node) => {
        const change = changes.get(node.id);
        return change ? mergeNode(node, change) : node;
      }),
    ...patch.addedNodes.filter((node) => !existing.has(node.id)).map(fromSavedNode),
  ];
}

export function patchEdges(edges: Edge[], patch: CanvasPatch): Edge[] {
  const removed = new Set(patch.removedEdges);
  const removedNodes = new Set(patch.removedNodes);
  const changes = new Map(patch.edges.map((edge) => [edge.id, edge]));
  const existing = new Set(edges.map((edge) => edge.id));
  return [
    ...edges
      .filter((edge) => !removed.has(edge.id))
      .map((edge) => ({ ...edge, ...changes.get(edge.id) })),
    ...patch.edges.filter((edge) => !existing.has(edge.id)),
  ].filter((edge) => !removedNodes.has(edge.source) && !removedNodes.has(edge.target));
}

export function patchCanvas(canvas: CanvasDocument, patch: CanvasPatch): CanvasDocument {
  return {
    title: patch.title ?? canvas.title,
    nodes: patchNodes(canvas.nodes, patch),
    edges: patchEdges(canvas.edges, patch),
  };
}
