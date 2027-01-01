"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Edge } from "@xyflow/react";
import { useSocketContext } from "@/contexts/SocketContext";
import {
  CanvasPatchSchema,
  diffCanvas,
  patchCanvas,
  patchEdges,
  patchNodes,
  toSavedEdge,
  toSavedNode,
} from "@/lib/graph/patch";
import type { CanvasDocument, CanvasNode, CanvasPatch } from "@/lib/graph/patch";

const SAVE_DELAY_MS = 2000;
const RETRY_DELAY_MS = 10000;

async function fetchCanvas(id: string): Promise<CanvasDocument> {
  const res = await fetch(`/api/canvas/${id}`);
  if (!res.ok) throw new Error("Failed to load canvas");
  const { canvas } = await res.json();
  if (!canvas) throw new Error("Failed to load canvas");
  return { title: canvas.title, nodes: canvas.nodes || [], edges: canvas.edges || [] };
}

/** Loads a canvas, saves its changes and shares them with other open clients. */
export function useCanvasDocument(id: string) {
  const { socket, isConnected } = useSocketContext();
  const [title, setTitle] = useState("Loading canvas...");
  const [nodes, setNodes] = useState<CanvasNode[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [isLoadingCanvas, setIsLoadingCanvas] = useState(true);
  const [saveStatus, setSaveStatus] = useState<"saved" | "saving" | "error">("saved");
  const [saveAttempt, setSaveAttempt] = useState(0);
  const [isJoined, setIsJoined] = useState(false);

  // `saved` is the last version known to be stored, `shared` the last version
  // other clients have. Both stay null until loading succeeds, so a failed load
  // can never overwrite the stored canvas.
  const latest = useRef<CanvasDocument>({ title, nodes, edges });
  const saved = useRef<CanvasDocument | null>(null);
  const shared = useRef<CanvasDocument | null>(null);
  const isSaving = useRef(false);
  const saveFailed = useRef(false);
  const isCatchingUp = useRef(false);

  useEffect(() => {
    latest.current = { title, nodes, edges };
  }, [title, nodes, edges]);

  const applyPatch = useCallback((patch: CanvasPatch) => {
    if (patch.title !== undefined) setTitle(patch.title);
    setNodes((current) => patchNodes(current, patch));
    setEdges((current) => patchEdges(current, patch));
  }, []);

  const applyRemotePatch = useCallback(
    (patch: CanvasPatch, isStored = false) => {
      if (!saved.current || !shared.current) return;
      // A live edit may never be stored: the sender's save can still fail. It stays
      // pending here until our own save confirms it. With unsaved work, keep even a
      // stored change pending, so our next full save cannot leave it out.
      if (isStored && !isSaving.current && !diffCanvas(saved.current, latest.current)) {
        saved.current = patchCanvas(saved.current, patch);
      }
      shared.current = patchCanvas(shared.current, patch);
      latest.current = patchCanvas(latest.current, patch);
      applyPatch(patch);
    },
    [applyPatch],
  );

  useEffect(() => {
    let isCurrent = true;
    saved.current = null;
    shared.current = null;
    setIsLoadingCanvas(true);
    fetchCanvas(id)
      .then((canvas) => {
        if (!isCurrent) return;
        saved.current = canvas;
        shared.current = canvas;
        latest.current = canvas;
        setTitle(canvas.title);
        setNodes(canvas.nodes);
        setEdges(canvas.edges);
      })
      .catch((err) => {
        if (!isCurrent) return;
        console.error("Error loading canvas:", err);
        setTitle("Error Loading Canvas");
      })
      .finally(() => {
        if (isCurrent) setIsLoadingCanvas(false);
      });
    return () => {
      isCurrent = false;
    };
  }, [id]);

  const save = useCallback(
    async (keepalive = false) => {
      const snapshot = latest.current;
      if (isCatchingUp.current && !keepalive) return;
      if (!saved.current || isSaving.current || !diffCanvas(saved.current, snapshot)) return;
      isSaving.current = true;
      try {
        const res = await fetch(`/api/canvas/${id}`, {
          method: "PATCH",
          keepalive,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: snapshot.title,
            nodes: snapshot.nodes.map(toSavedNode),
            edges: snapshot.edges.map(toSavedEdge),
          }),
        });
        if (!res.ok) throw new Error(`Save failed with status ${res.status}`);
        saved.current = snapshot;
        saveFailed.current = false;
      } catch (err) {
        console.error("Failed to auto-save canvas:", err);
        saveFailed.current = true;
      } finally {
        isSaving.current = false;
        // Check again for edits made while this request was running.
        setSaveAttempt((attempt) => attempt + 1);
      }
    },
    [id],
  );

  // Auto-save after a pause in editing.
  useEffect(() => {
    if (!saved.current) return;
    if (!diffCanvas(saved.current, { title, nodes, edges })) {
      setSaveStatus("saved");
      return;
    }
    setSaveStatus(saveFailed.current ? "error" : "saving");
    const timeout = setTimeout(save, saveFailed.current ? RETRY_DELAY_MS : SAVE_DELAY_MS);
    return () => clearTimeout(timeout);
  }, [title, nodes, edges, saveAttempt, save]);

  // Do not lose the last edit when leaving before the pause has passed.
  useEffect(() => {
    const flush = () => void save(true);
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      void save();
    };
  }, [save]);

  // Join the canvas room, then fetch whatever changed before joining.
  useEffect(() => {
    if (!socket || !isConnected || isLoadingCanvas || !saved.current) return;
    let isCurrent = true;

    // Incoming edits can be newer than the stored canvas, so they wait here until
    // it has been applied and are then replayed in order.
    let queued: CanvasPatch[] | null = [];

    const catchUp = async () => {
      isCatchingUp.current = true;
      try {
        // Saving in the meantime would leave it unclear whose change is stored.
        while (isSaving.current) await new Promise((resolve) => setTimeout(resolve, 100));
        const base = saved.current;
        const stored = await fetchCanvas(id);
        const patch = isCurrent && base ? diffCanvas(base, stored) : null;
        if (patch) applyRemotePatch(patch, true);
      } finally {
        if (isCurrent) {
          queued?.forEach((live) => applyRemotePatch(live));
          queued = null;
          isCatchingUp.current = false;
          setSaveAttempt((attempt) => attempt + 1);
        }
      }
    };
    const handlePatch = (message: { canvasId: string; patch: unknown }) => {
      if (message.canvasId !== id) return;
      const parsed = CanvasPatchSchema.safeParse(message.patch);
      if (!parsed.success) return;
      if (queued) queued.push(parsed.data);
      else applyRemotePatch(parsed.data);
    };
    // A new client loads the stored canvas, so send it what is not stored yet.
    const handlePeerJoined = (message: { canvasId: string }) => {
      if (message.canvasId !== id || !saved.current) return;
      const patch = diffCanvas(saved.current, latest.current);
      if (patch) socket.emit("canvas:patch", { canvasId: id, patch });
    };

    socket.on("canvas:patch", handlePatch);
    socket.on("canvas:peer-joined", handlePeerJoined);
    socket.emit("canvas:join", id, (response: { ok: boolean }) => {
      if (!isCurrent || !response.ok) return;
      setIsJoined(true);
      catchUp().catch((err) => console.error("Failed to refresh canvas:", err));
    });

    return () => {
      isCurrent = false;
      isCatchingUp.current = false;
      setIsJoined(false);
      socket.off("canvas:patch", handlePatch);
      socket.off("canvas:peer-joined", handlePeerJoined);
      socket.emit("leave-room", `canvas:${id}`);
    };
  }, [socket, isConnected, isLoadingCanvas, id, applyRemotePatch]);

  // Share local changes. Incoming ones are already part of `shared`.
  useEffect(() => {
    if (!isJoined || !shared.current) return;
    const current = { title, nodes, edges };
    const patch = diffCanvas(shared.current, current);
    if (!patch) return;
    shared.current = current;
    socket?.emit("canvas:patch", { canvasId: id, patch });
  }, [socket, isJoined, id, title, nodes, edges]);

  return {
    title, setTitle, nodes, setNodes, edges, setEdges,
    isLoadingCanvas, saveStatus, applyPatch,
  };
}
