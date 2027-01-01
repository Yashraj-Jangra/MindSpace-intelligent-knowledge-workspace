"use client";

import React, { useCallback, useMemo, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  addEdge,
  Connection,
  Edge,
  Node,
  BackgroundVariant,
  Panel,
} from "@xyflow/react";
import { ConceptNode } from "../nodes/ConceptNode";
import { FrameNode } from "../nodes/FrameNode";
import { CanvasTemplateModal } from "./CanvasTemplateModal";
import { getCanvasSyncFingerprint } from "./canvas-sync";
import { LayoutGrid, ShieldCheck, Layout, Sparkles } from "lucide-react";
import { calculateElkLayout } from "@/lib/graph/layout";
import { MindSpaceNodeData } from "@/lib/graph/transformer";
import { diffCanvas } from "@/lib/graph/patch";
import type { CanvasPatch } from "@/lib/graph/patch";

// Stylus System Imports
import {
  VectorStroke,
  StylusTool,
  PenSubtype,
  LineType,
  StylusSettings,
  DEFAULT_STYLUS_SETTINGS,
  StylusButtonAction,
} from "@/lib/stylus/stylus-types";
import { NativeStylusCanvas } from "../editor/stylus/NativeStylusCanvas";
import { StylusDock } from "../editor/stylus/StylusDock";
import { StylusSettingsModal } from "../editor/stylus/StylusSettingsModal";
import { useStylusHardware } from "@/hooks/useStylusHardware";
import { recognizeInkToText } from "@/lib/stylus/ink-to-text";

interface MindSpaceCanvasProps {
  canvasId?: string;
  graphRevision?: number;
  initialNodes?: Node<MindSpaceNodeData>[];
  initialEdges?: Edge[];
  /** Reports edits made on the canvas so the page can save and share them. */
  onGraphChange?: (patch: CanvasPatch) => void;
  onExpandNode?: (nodeId: string, label: string, markdown: string) => void;
  onSetReminder?: (nodeId: string, label: string) => void;
}

const STATIC_NODE_TYPES = {
  conceptNode: ConceptNode,
  frameNode: FrameNode,
};

export function MindSpaceCanvas({
  canvasId,
  graphRevision = 0,
  initialNodes = [],
  initialEdges = [],
  onGraphChange,
  onExpandNode,
  onSetReminder,
}: MindSpaceCanvasProps) {
  const enrichedNodes = useMemo(() => {
    return initialNodes.map((n) => ({
      ...n,
      // Frames sit behind the nodes they group.
      ...(n.type === "frameNode" ? { style: { ...n.style, zIndex: -1 } } : {}),
      data: {
        ...n.data,
        onExpandTopic: onExpandNode,
        onSetReminder: onSetReminder,
      },
    }));
  }, [initialNodes, onExpandNode, onSetReminder]);

  const [nodes, setNodes, onNodesChange] = useNodesState(enrichedNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);

  // Stylus Canvas State
  const [activeTool, setActiveTool] = useState<StylusTool>("pen");
  const [activePenSubtype, setActivePenSubtype] =
    useState<PenSubtype>("ballpoint");
  const [activeColor, setActiveColor] = useState<string>("#FF3D00");
  const [strokeWidth, setStrokeWidth] = useState<number>(3);
  const [lineType, setLineType] = useState<LineType>("solid");
  const [stylusSettings, setStylusSettings] = useState<StylusSettings>(
    DEFAULT_STYLUS_SETTINGS,
  );
  const [strokes, setStrokes] = useState<VectorStroke[]>([]);
  const [undoStack, setUndoStack] = useState<VectorStroke[][]>([]);
  const [redoStack, setRedoStack] = useState<VectorStroke[][]>([]);
  const [isStylusSettingsOpen, setIsStylusSettingsOpen] = useState(false);
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);

  // Template Handlers
  const handleSelectTemplate = async (templateKey: string) => {
    const res = await fetch("/api/ai/template", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ templateKey, canvasId }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.nodes) setNodes(data.nodes);
      if (data.edges) setEdges(data.edges);
    }
  };

  const handleGenerateCustomTemplate = async (prompt: string) => {
    const res = await fetch("/api/ai/template", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, canvasId }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.nodes) setNodes(data.nodes);
      if (data.edges) setEdges(data.edges);
    }
  };

  // Guard external sync to prevent destroying React Flow drag & animation loop
  const lastSyncFingerprintRef = React.useRef("");
  // The last props handled. The page takes a moment to pass a reported edit back,
  // and re-reading its old props meanwhile would undo that edit.
  const seenPropsRef = React.useRef<object[]>([]);
  // Confirms that the last incoming graph has reached the local state.
  const syncCountRef = React.useRef(0);
  const [appliedSync, setAppliedSync] = useState(0);
  const previousGraphRef = React.useRef({ nodes: initialNodes, edges: initialEdges, graphRevision });
  React.useEffect(() => {
    const hasNewProps =
      seenPropsRef.current[0] !== initialNodes || seenPropsRef.current[1] !== initialEdges;
    seenPropsRef.current = [initialNodes, initialEdges];
    const fingerprint = hasNewProps
      ? getCanvasSyncFingerprint(initialNodes, initialEdges)
      : lastSyncFingerprintRef.current;

    const replaced = previousGraphRef.current.graphRevision !== graphRevision;
    if (replaced || lastSyncFingerprintRef.current !== fingerprint) {
      lastSyncFingerprintRef.current = fingerprint;
      const previous = previousGraphRef.current;
      previousGraphRef.current = { nodes: initialNodes, edges: initialEdges, graphRevision };
      setAppliedSync(++syncCountRef.current);
      // Generation and document uploads replace the entire graph, even with identical IDs.
      if (replaced) {
        setNodes(enrichedNodes);
        setEdges(initialEdges);
        return;
      }
      const removed = new Set(previous.nodes.map((node) => node.id));
      for (const node of initialNodes) removed.delete(node.id);
      setNodes((local) => {
        const old = new Map(previous.nodes.map((node) => [node.id, node]));
        const incoming = new Map(enrichedNodes.map((node) => [node.id, node]));
        const result = local.filter((node) => !old.has(node.id) || incoming.has(node.id)).map((node) => {
          const before = old.get(node.id);
          const next = incoming.get(node.id);
          if (!before || !next) return node;
          return {
            ...node,
            type: before.type !== next.type ? next.type : node.type,
            position: before.position.x !== next.position.x || before.position.y !== next.position.y ? next.position : node.position,
            width: before.width !== next.width ? next.width : node.width,
            height: before.height !== next.height ? next.height : node.height,
            data: {
              ...node.data,
              ...Object.fromEntries(Object.entries(next.data).filter(([key, value]) =>
                key === "onExpandTopic" || key === "onSetReminder" ||
                !Object.is(before.data[key], value),
              )),
              ...(before.data.markdown !== next.data.markdown ? { markdown: next.data.markdown } : {}),
            },
          };
        });
        for (const node of enrichedNodes) if (!old.has(node.id) && !local.some((item) => item.id === node.id)) result.push(node);
        return result;
      });
      setEdges((local) => {
        const old = new Map(previous.edges.map((edge) => [edge.id, edge]));
        const incoming = new Map(initialEdges.map((edge) => [edge.id, edge]));
        const result = local.filter((edge) => !old.has(edge.id) || incoming.has(edge.id)).map((edge) => {
          const before = old.get(edge.id);
          const next = incoming.get(edge.id);
          if (!before || !next) return edge;
          return { ...edge, source: before.source !== next.source ? next.source : edge.source, target: before.target !== next.target ? next.target : edge.target };
        });
        for (const edge of initialEdges) if (!old.has(edge.id) && !local.some((item) => item.id === edge.id)) result.push(edge);
        return result.filter((edge) => !removed.has(edge.source) && !removed.has(edge.target));
      });
      return;
    }

    // Report local edits once a drag or resize ends. Until the last incoming graph
    // is applied, the local state is behind it and would look like an edit.
    if (!onGraphChange || appliedSync !== syncCountRef.current) return;
    if (nodes.some((node) => node.dragging || node.resizing)) return;
    const patch = diffCanvas({ title: "", ...previousGraphRef.current }, { title: "", nodes, edges });
    if (!patch) return;
    previousGraphRef.current = { nodes, edges, graphRevision };
    lastSyncFingerprintRef.current = getCanvasSyncFingerprint(nodes, edges);
    onGraphChange(patch);
  }, [graphRevision, initialNodes, initialEdges, enrichedNodes, nodes, edges, appliedSync, onGraphChange, setNodes, setEdges]);

  const onConnect = useCallback(
    (params: Connection) =>
      setEdges((eds) =>
        addEdge(
          {
            ...params,
            type: "smoothstep",
            animated: true,
            style: { stroke: "#FF3D00", strokeWidth: 2 },
          },
          eds,
        ),
      ),
    [setEdges],
  );

  // Auto-layout trigger handler
  const handleAutoLayout = async () => {
    const layoutedNodes = await calculateElkLayout(nodes, edges, "RIGHT");
    setNodes(layoutedNodes as any);
  };

  // Add Frame container handler
  const handleAddFrame = () => {
    const frameId = `frame_${Date.now()}`;
    const newFrame = {
      id: frameId,
      type: "frameNode",
      position: { x: 100, y: 100 },
      data: {
        label: "Section Frame",
        color: "#FF3D00",
        type: "CONCEPT" as const,
        onExpandTopic: onExpandNode,
        onSetReminder: onSetReminder,
      },
      width: 400,
      height: 260,
      style: { zIndex: -1 },
    };
    setNodes((nds) => [newFrame as any, ...nds]);
  };

  // Undo / Redo Stacks for Canvas Ink
  const handleStrokesChange = (nextStrokes: VectorStroke[]) => {
    setUndoStack((prev) => [...prev, strokes]);
    setRedoStack([]);
    setStrokes(nextStrokes);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setRedoStack((prev) => [...prev, strokes]);
    setStrokes(previous);
    setUndoStack((prev) => prev.slice(0, prev.length - 1));
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((prev) => [...prev, strokes]);
    setStrokes(next);
    setRedoStack((prev) => prev.slice(0, prev.length - 1));
  };

  const handleClearStrokes = () => {
    if (confirm("Clear all freehand stylus annotations on this canvas?")) {
      handleStrokesChange([]);
    }
  };

  const handleConvertInkToText = async () => {
    if (!strokes.length) return;
    const result = await recognizeInkToText(strokes);
    if (result && result.text) {
      alert(`Recognized Ink Text: "${result.text}"`);
    }
  };

  // Hardware Button Event Handler Hook
  const handleHardwareAction = useCallback(
    (action: StylusButtonAction) => {
      switch (action) {
        case "toggle_eraser":
          setActiveTool((prev) => (prev === "eraser" ? "pen" : "eraser"));
          break;
        case "undo":
          handleUndo();
          break;
        case "redo":
          handleRedo();
          break;
        case "cycle_color":
          setActiveColor((prev) =>
            prev === "#FF3D00"
              ? "#FAFAFA"
              : prev === "#FAFAFA"
                ? "#4285F4"
                : "#FF3D00",
          );
          break;
        case "clear_ink":
          handleClearStrokes();
          break;
      }
    },
    [strokes],
  );

  useStylusHardware({
    settings: stylusSettings,
    onExecuteAction: handleHardwareAction,
  });

  return (
    <div className="w-full h-full relative bg-[#0A0A0A] overflow-hidden">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        nodeTypes={STATIC_NODE_TYPES}
        fitView
        minZoom={0.15}
        maxZoom={2.5}
        elevateNodesOnSelect={false}
        nodesDraggable={!stylusSettings.isStylusModeActive}
        nodesConnectable={!stylusSettings.isStylusModeActive}
        elementsSelectable={!stylusSettings.isStylusModeActive}
        panOnDrag={!stylusSettings.isStylusModeActive}
        zoomOnPinch={true}
        zoomOnScroll={true}
        panOnScroll={false}
        onlyRenderVisibleElements={true}
        proOptions={{ hideAttribution: true }}
      >
        <Background
          variant={BackgroundVariant.Lines}
          gap={36}
          size={1}
          color="#161616"
        />
        <Controls position="bottom-right" />
        <MiniMap
          nodeColor={() => "#FF3D00"}
          maskColor="rgba(10, 10, 10, 0.8)"
        />

        {/* Floating Top Control Panel */}
        <Panel
          position="top-right"
          className="flex items-center gap-2 bg-[#0F0F0F] border border-[#262626] p-1.5 font-sans"
        >
          <button
            type="button"
            onClick={() => setIsTemplateModalOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono uppercase tracking-wider text-[#FF3D00] hover:text-[#FAFAFA] border border-[#FF3D00]/50 hover:border-[#FF3D00] bg-[#141414] transition-colors"
            title="Browse Canvas Architecture Blueprints and AI Templates"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Templates</span>
          </button>

          <button
            type="button"
            onClick={handleAddFrame}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono uppercase tracking-wider text-[#FAFAFA] hover:text-[#FF3D00] border border-[#262626] hover:border-[#FF3D00] bg-[#141414] transition-colors"
            title="Add Group Frame container to organize nodes"
          >
            <Layout className="w-3.5 h-3.5 text-[#FF3D00]" />
            <span>+ Frame</span>
          </button>

          <button
            onClick={() =>
              setStylusSettings((prev) => ({
                ...prev,
                isStylusModeActive: !prev.isStylusModeActive,
              }))
            }
            className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono uppercase tracking-wider font-bold transition-colors ${
              stylusSettings.isStylusModeActive
                ? "border-[#FF3D00] bg-[#FF3D00] text-[#0A0A0A]"
                : "border-[#262626] text-[#737373] hover:text-[#FAFAFA]"
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              {stylusSettings.isStylusModeActive ? "Stylus ON" : "Stylus OFF"}
            </span>
          </button>

          <button
            onClick={handleAutoLayout}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono uppercase tracking-wider text-[#FAFAFA] hover:text-[#FF3D00] border border-[#262626] hover:border-[#FF3D00] bg-[#141414] transition-colors"
          >
            <LayoutGrid className="w-3.5 h-3.5 stroke-[1.5]" />
            <span>Auto Layout</span>
          </button>
        </Panel>
      </ReactFlow>

      {/* Freehand Stylus Overlay Canvas over React Flow (Only intercepts pointers when Stylus is ON) */}
      <NativeStylusCanvas
        isActive={stylusSettings.isStylusModeActive}
        activeTool={activeTool}
        activePenSubtype={activePenSubtype}
        activeColor={activeColor}
        strokeWidth={strokeWidth}
        lineType={lineType}
        settings={stylusSettings}
        strokes={strokes}
        onStrokesChange={handleStrokesChange}
      />

      {/* Floating Bottom Stylus Control Dock */}
      <StylusDock
        activeTool={activeTool}
        onSelectTool={setActiveTool}
        activePenSubtype={activePenSubtype}
        onSelectPenSubtype={setActivePenSubtype}
        activeColor={activeColor}
        onChangeColor={setActiveColor}
        strokeWidth={strokeWidth}
        onChangeWidth={setStrokeWidth}
        lineType={lineType}
        onChangeLineType={setLineType}
        settings={stylusSettings}
        onToggleStylusMode={() =>
          setStylusSettings((prev) => ({
            ...prev,
            isStylusModeActive: !prev.isStylusModeActive,
          }))
        }
        onToggleAutoShape={() =>
          setStylusSettings((prev) => ({
            ...prev,
            autoShapeRecognition: !prev.autoShapeRecognition,
          }))
        }
        onUndo={handleUndo}
        onRedo={handleRedo}
        onClear={handleClearStrokes}
        onConvertInkToText={handleConvertInkToText}
        onOpenSettings={() => setIsStylusSettingsOpen(true)}
      />

      {/* Hardware Settings Modal Drawer */}
      <StylusSettingsModal
        isOpen={isStylusSettingsOpen}
        onClose={() => setIsStylusSettingsOpen(false)}
        settings={stylusSettings}
        onUpdateSettings={(newSettings) =>
          setStylusSettings((prev) => ({ ...prev, ...newSettings }))
        }
      />

      {/* Canvas Blueprints & AI Templates Modal */}
      <CanvasTemplateModal
        isOpen={isTemplateModalOpen}
        onClose={() => setIsTemplateModalOpen(false)}
        onSelectTemplate={handleSelectTemplate}
        onGenerateCustom={handleGenerateCustomTemplate}
      />
    </div>
  );
}
