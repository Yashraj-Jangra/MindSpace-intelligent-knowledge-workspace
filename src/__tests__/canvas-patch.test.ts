import assert from "node:assert/strict";
import { test } from "node:test";
import type { Edge } from "@xyflow/react";
import { CanvasPatchSchema, diffCanvas, patchCanvas } from "../lib/graph/patch";
import type { CanvasDocument, CanvasNode } from "../lib/graph/patch";

const node = (id: string, x = 0): CanvasNode => ({
  id,
  type: "conceptNode",
  position: { x, y: 0 },
  data: { label: id, markdown: "Notes", color: "#FF3D00", type: "CONCEPT" },
});
const edge = (source: string, target: string): Edge => ({ id: `${source}-${target}`, source, target });
const base: CanvasDocument = {
  title: "Plan",
  nodes: [node("a"), node("b"), node("c")],
  edges: [edge("a", "b"), edge("b", "c")],
};

function patchBetween(before: CanvasDocument, after: CanvasDocument) {
  const patch = diffCanvas(before, after);
  assert.ok(patch);
  // Clients receive patches as JSON and validate them.
  return CanvasPatchSchema.parse(JSON.parse(JSON.stringify(patch)));
}

test("ignores selection, measurements and callbacks", () => {
  const nodes = base.nodes.map((item) => ({
    ...item,
    selected: true,
    measured: { width: 260, height: 90 },
    data: { ...item.data, onExpandTopic: () => undefined },
  }));
  assert.equal(diffCanvas(base, { ...base, nodes }), null);
});

test("carries a move, deletion, new frame and new connection to another client", () => {
  const frame: CanvasNode = { ...node("frame"), type: "frameNode", width: 400, height: 260 };
  const after: CanvasDocument = {
    title: "Renamed",
    nodes: [frame, node("a", 50), node("c")],
    edges: [edge("a", "c")],
  };
  const patch = patchBetween(base, after);
  const result = patchCanvas(base, patch);

  assert.equal(diffCanvas(result, after), null);
  assert.equal(result.nodes.find((item) => item.id === "frame")?.type, "frameNode");
  assert.equal(diffCanvas(patchCanvas(result, patch), after), null, "applying it twice is harmless");
});

test("edits to different fields of the same node are both kept", () => {
  const moved = patchBetween(base, { ...base, nodes: [node("a", 50), node("b"), node("c")] });
  const rewritten: CanvasDocument = {
    ...base,
    nodes: base.nodes.map((item) =>
      item.id === "a" ? { ...item, data: { ...item.data, markdown: "Rewritten" } } : item,
    ),
  };
  const result = patchCanvas(rewritten, moved).nodes[0];
  assert.equal(result.position.x, 50);
  assert.equal(result.data.markdown, "Rewritten");
});

test("removing a node also drops connections this client added to it", () => {
  const patch = patchBetween(base, { ...base, nodes: [node("a"), node("b")], edges: [edge("a", "b")] });
  const local = { ...base, edges: [...base.edges, edge("a", "c")] };
  assert.deepEqual(patchCanvas(local, patch).edges.map((item) => item.id), ["a-b"]);
});

test("rejects malformed patches", () => {
  assert.equal(CanvasPatchSchema.safeParse({ addedNodes: [{ id: "a" }] }).success, false);
});
