import assert from "node:assert/strict";
import { test } from "node:test";
import { applyNodeChanges, type Edge, type Node } from "@xyflow/react";
import { getCanvasSyncFingerprint } from "../components/canvas/canvas-sync";
import type { MindSpaceNodeData } from "../lib/graph/transformer";

const node: Node<MindSpaceNodeData> = {
  id: "note",
  type: "conceptNode",
  position: { x: 20, y: 40 },
  data: { label: "Meeting", markdown: "Plan A", color: "#FF3D00", type: "CONCEPT" },
};
const edge: Edge = { id: "link", source: node.id, target: "another-note" };
const initial = getCanvasSyncFingerprint([node], [edge]);

test("detects external graph changes even when node IDs and labels stay the same", () => {
  const updates: [string, Node<MindSpaceNodeData>][] = [
    ["x", { ...node, position: { ...node.position, x: 21 } }],
    ["y", { ...node, position: { ...node.position, y: 41 } }],
    ["markdown of the same length", { ...node, data: { ...node.data, markdown: "Plan B" } }],
    ["removed markdown", { ...node, data: { ...node.data, markdown: undefined } }],
    ["color", { ...node, data: { ...node.data, color: "#4285F4" } }],
    ["data type", { ...node, data: { ...node.data, type: "TEXT_NOTE" } }],
    ["node renderer type", { ...node, type: "frameNode" }],
  ];

  for (const [field, update] of updates) {
    assert.notEqual(getCanvasSyncFingerprint([update], [edge]), initial, field);
  }
  assert.notEqual(getCanvasSyncFingerprint([node], [{ ...edge, target: "updated" }]), initial);
  assert.notEqual(getCanvasSyncFingerprint([], []), initial);
});

test("a local drag and equivalent incoming props do not change the external sync fingerprint", () => {
  const draggedPosition = { x: 100, y: 160 };
  const [dragged] = applyNodeChanges(
    [{ id: node.id, type: "position", position: draggedPosition, dragging: true }],
    [node],
  );
  const parentRerender = {
    ...node,
    position: { ...node.position },
    data: { ...node.data, onCopilotAction: () => undefined },
  };

  assert.deepEqual(dragged.position, draggedPosition);
  assert.equal(dragged.dragging, true);
  assert.deepEqual(node.position, { x: 20, y: 40 });
  assert.equal(getCanvasSyncFingerprint([parentRerender], [{ ...edge }]), initial);
  assert.notEqual(
    getCanvasSyncFingerprint([{ ...parentRerender, position: draggedPosition }], [edge]),
    initial,
  );
});
