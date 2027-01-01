import assert from "node:assert/strict";
import { test } from "node:test";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import type { CanvasPatch } from "../lib/graph/patch";

test("a live edit is not shown as saved before a save of it succeeds", async (t) => {
  const handlers = new Map<string, (message: { canvasId: string; patch: CanvasPatch }) => void>();
  const socket = {
    on: (event: string, handler: (message: { canvasId: string; patch: CanvasPatch }) => void) =>
      handlers.set(event, handler),
    off: () => undefined,
    emit: (event: string, _data: unknown, ack?: (response: { ok: boolean }) => void) => {
      if (event === "canvas:join") ack?.({ ok: true });
    },
  };

  const resolved = require.resolve("../contexts/SocketContext");
  const original: unknown = require(resolved);
  const module = require.cache[resolved];
  assert.ok(module && original && typeof original === "object");
  module.exports = { ...original, useSocketContext: () => ({ socket, isConnected: true }) };
  t.after(() => { module.exports = original; });

  // The sender's save fails, so the server keeps the old title.
  const sent: string[] = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") sent.push(JSON.parse(String(init.body)).title);
    return Response.json({ canvas: { title: "Stored", nodes: [], edges: [] } });
  });
  t.mock.timers.enable({ apis: ["setTimeout"] });

  // The hook renders nothing, so ReactDOM only needs somewhere to attach.
  const document = Object.assign(new EventTarget(), { nodeType: 9 });
  const container = Object.assign(new EventTarget(), { nodeType: 1, tagName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", ownerDocument: document });
  const window = Object.assign(new EventTarget(), { HTMLIFrameElement: class {} });
  for (const [name, value] of Object.entries({ window, document, IS_REACT_ACT_ENVIRONMENT: true })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, name, previous);
      else Reflect.deleteProperty(globalThis, name);
    });
  }

  const { useCanvasDocument } =
    require("../hooks/useCanvasDocument") as typeof import("../hooks/useCanvasDocument");
  let canvas: ReturnType<typeof useCanvasDocument> | undefined;
  function Receiver() {
    canvas = useCanvasDocument("plan");
    return null;
  }
  const root = createRoot(container as unknown as HTMLElement);

  try {
    await act(async () => root.render(createElement(Receiver)));
    assert.equal(canvas?.title, "Stored");
    assert.equal(canvas?.saveStatus, "saved");

    const patch = { title: "Live", addedNodes: [], changedNodes: [], removedNodes: [], edges: [], removedEdges: [] };
    await act(async () => handlers.get("canvas:patch")?.({ canvasId: "plan", patch }));
    assert.equal(canvas?.title, "Live");
    assert.equal(canvas?.saveStatus, "saving", "the edit is not stored yet");

    await act(async () => t.mock.timers.tick(2000));
    assert.deepEqual(sent, ["Live"], "the receiver stores the edit itself");
    assert.equal(canvas?.saveStatus, "saved");
  } finally {
    await act(async () => root.unmount());
  }
});
