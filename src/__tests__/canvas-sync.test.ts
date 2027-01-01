import assert from "node:assert/strict";
import { test } from "node:test";
import { act, createElement, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import type { Edge, Node, ReactFlowProps } from "@xyflow/react";
import { getCanvasSyncFingerprint } from "../components/canvas/canvas-sync";
import type { MindSpaceNodeData } from "../lib/graph/transformer";
import type { CanvasPatch } from "../lib/graph/patch";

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
    ["width", { ...node, width: 500 }],
    ["height", { ...node, height: 300 }],
  ];

  for (const [field, update] of updates) {
    assert.notEqual(getCanvasSyncFingerprint([update], [edge]), initial, field);
  }
  assert.notEqual(getCanvasSyncFingerprint([node], [{ ...edge, target: "updated" }]), initial);
  assert.notEqual(getCanvasSyncFingerprint([], []), initial);
});

type CanvasFlowProps = ReactFlowProps<Node<MindSpaceNodeData>>;

// ReactDOM only mounts the canvas's host div in this test. The flow renderer
// and stylus overlays would otherwise require browser layout and canvas APIs.
function createTestContainer() {
  class HostDiv extends EventTarget {
    nodeType = 1;
    tagName = "DIV";
    namespaceURI = "http://www.w3.org/1999/xhtml";
    ownerDocument = document;
    appendChild() {}
    removeChild() {}
    setAttribute() {}
  }
  const window = Object.assign(new EventTarget(), { HTMLIFrameElement: class {} });
  const document = Object.assign(new EventTarget(), { createElement: () => new HostDiv() });
  return { window, document, container: new HostDiv() };
}

test("MindSpaceCanvas preserves a drag across equivalent props and applies changed props", async (t) => {
  let committedFlow: CanvasFlowProps | undefined;
  function FlowOutput(props: CanvasFlowProps) {
    useLayoutEffect(() => { committedFlow = props; });
    return null;
  }

  // Keep the actual React Flow state hooks and record what the canvas passes
  // to its browser-only renderer after each commit.
  function replaceRenderer(path: string, renderer: object) {
    const resolved = require.resolve(path);
    const original: unknown = require(resolved);
    const module = require.cache[resolved];
    assert.ok(module);
    assert.ok(original && typeof original === "object");
    module.exports = { ...original, ...renderer };
    t.after(() => { module.exports = original; });
  }
  replaceRenderer("@xyflow/react", { ReactFlow: FlowOutput });
  replaceRenderer("../components/editor/stylus/NativeStylusCanvas", { NativeStylusCanvas: () => null });
  replaceRenderer("../components/editor/stylus/StylusDock", { StylusDock: () => null });

  const { MindSpaceCanvas: Canvas } =
    require("../components/canvas/MindSpaceCanvas") as typeof import("../components/canvas/MindSpaceCanvas");
  const { window, document, container } = createTestContainer();
  for (const [name, value] of Object.entries({ window, document, IS_REACT_ACT_ENVIRONMENT: true })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else Reflect.deleteProperty(globalThis, name);
    });
  }

  let onGraphChange: ((patch: CanvasPatch) => void) | undefined;
  const root = createRoot(container as unknown as HTMLElement);
  function flow() {
    assert.ok(committedFlow);
    return committedFlow;
  }
  function renderedNote() {
    const note = flow().nodes?.[0];
    assert.ok(note);
    return note;
  }
  async function render(incomingNode: Node<MindSpaceNodeData>, incomingEdge = { ...edge }, graphRevision = 0) {
    await act(() => {
      root.render(createElement(Canvas, {
        graphRevision,
        initialNodes: [incomingNode],
        initialEdges: [incomingEdge],
        onGraphChange,
        onExpandNode: () => undefined,
        onSetReminder: () => undefined,
      }));
    });
  }

  const draggedPosition = { x: 100, y: 160 };
  const externalPosition = { x: 180, y: 130 };

  try {
    await render(node);
    assert.deepEqual(renderedNote().position, node.position);

    const { onNodesChange } = flow();
    assert.ok(onNodesChange);
    await act(() => {
      onNodesChange([{ id: node.id, type: "position", position: draggedPosition, dragging: true }]);
    });
    assert.deepEqual(renderedNote().position, draggedPosition, "drag updates the controlled node");
    const localFrame = { ...node, id: "local-frame" };
    const localEdge = { id: "local-edge", source: "note", target: "local-frame" };
    await act(() => {
      flow().onNodesChange?.([{ type: "add", item: localFrame }]);
      flow().onEdgesChange?.([{ type: "add", item: localEdge }]);
    });

    const equivalent = { ...node, position: { ...node.position }, data: { ...node.data } };
    await render(equivalent);
    assert.deepEqual(renderedNote().position, draggedPosition, "equivalent props preserve the drag");

    const edited = { ...equivalent, data: { ...equivalent.data, markdown: "Plan B" } };
    await render(edited);
    assert.equal(renderedNote().data.markdown, "Plan B", "incoming Markdown is applied");
    assert.deepEqual(renderedNote().position, draggedPosition, "Markdown updates preserve the drag");
    assert.ok(flow().nodes?.some((item) => item.id === localFrame.id));
    assert.ok(flow().edges?.some((item) => item.id === localEdge.id));

    await render({ ...edited, position: externalPosition });
    assert.deepEqual(renderedNote().position, externalPosition, "incoming position is applied");

    const replacement = { ...node, id: "new-note" };
    const newEdge = { ...edge, source: replacement.id };
    await render(replacement, newEdge);
    assert.ok(!flow().edges?.some((item) => item.id === localEdge.id));
    assert.ok(flow().nodes?.some((item) => item.id === localFrame.id));
    await render(replacement, newEdge, 1);
    assert.deepEqual(flow().nodes?.map((item) => item.id), ["new-note"]);
    assert.deepEqual(flow().edges, [newEdge]);

    // With a page listening, an edit is reported once, after the drag ends.
    const reported: CanvasPatch[] = [];
    onGraphChange = (patch) => reported.push(patch);
    await render(replacement, newEdge, 1);
    assert.equal(reported.length, 0, "incoming graphs are not reported as edits");
    const move = (dragging: boolean) => act(() => {
      flow().onNodesChange?.([{ id: "new-note", type: "position", position: draggedPosition, dragging }]);
    });
    await move(true);
    assert.equal(reported.length, 0, "nothing is reported during the drag");
    await move(false);
    assert.deepEqual(reported.map((patch) => patch.changedNodes), [[{ id: "new-note", position: draggedPosition }]]);
    await render({ ...replacement, position: draggedPosition }, newEdge, 1);
    assert.equal(reported.length, 1, "the page passing the edit back does not report it again");
    await render({ ...replacement, position: externalPosition }, newEdge, 1);
    assert.deepEqual(renderedNote().position, externalPosition);
    assert.equal(reported.length, 1, "another client's edit is not reported as local");

    // Another client resizes without moving the top-left corner, during a local drag.
    const resized = { ...replacement, position: externalPosition, width: 500, height: 320 };
    await move(true);
    await render(resized, newEdge, 1);
    assert.deepEqual([renderedNote().width, renderedNote().height], [500, 320], "incoming size is applied");
    assert.deepEqual(renderedNote().position, draggedPosition, "a resize preserves the local drag");
    await move(false);
    assert.deepEqual(reported[1]?.changedNodes, [{ id: "new-note", position: draggedPosition }], "the old size is not reported back");
    await render({ ...resized, position: draggedPosition }, newEdge, 1);
    await render({ ...resized, position: draggedPosition, width: 420, height: 270 }, newEdge, 1);
    assert.deepEqual([renderedNote().width, renderedNote().height], [420, 270], "a size-only change is applied");
    assert.equal(reported.length, 2, "an incoming size is not echoed");
  } finally {
    await act(() => root.unmount());
  }
});
