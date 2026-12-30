import type { Edge, Node } from "@xyflow/react";
import type { MindSpaceNodeData } from "@/lib/graph/transformer";

export function getCanvasSyncFingerprint(
  nodes: readonly Node<MindSpaceNodeData>[],
  edges: readonly Edge[],
): string {
  // Compare the incoming graph, without local React Flow state or UI callbacks.
  return JSON.stringify([
    nodes.map(({ id, type, position, data }) => [
      id,
      type,
      position.x,
      position.y,
      data?.label,
      data?.markdown,
      data?.color,
      data?.type,
    ]),
    edges.map(({ id, source, target }) => [id, source, target]),
  ]);
}
