import fs from 'fs';
import path from 'path';
import { prisma, isDbDisabled, disableDbCircuitBreaker } from './db';
import { NodeType, EdgeType, Prisma } from '@prisma/client';

export interface StoredCanvas {
  id: string;
  userId: string;
  title: string;
  description?: string | null;
  isPublic: boolean;
  viewportX: number;
  viewportY: number;
  zoom: number;
  layoutEngine: string;
  nodes: any[];
  edges: any[];
  createdAt: string;
  updatedAt: string;
}

const DATA_DIR = path.join(process.cwd(), '.data');
const CANVASES_FILE = path.join(DATA_DIR, 'canvases.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(CANVASES_FILE)) {
    fs.writeFileSync(CANVASES_FILE, JSON.stringify([]), 'utf-8');
  }
}

function getLocalCanvases(): StoredCanvas[] {
  try {
    ensureDataDir();
    const data = fs.readFileSync(CANVASES_FILE, 'utf-8');
    return JSON.parse(data);
  } catch (error) {
    return [];
  }
}

function saveLocalCanvas(canvas: StoredCanvas) {
  try {
    ensureDataDir();
    const canvases = getLocalCanvases();
    const existingIdx = canvases.findIndex((c) => c.id === canvas.id);
    if (existingIdx >= 0) {
      canvases[existingIdx] = canvas;
    } else {
      canvases.unshift(canvas);
    }
    fs.writeFileSync(CANVASES_FILE, JSON.stringify(canvases, null, 2), 'utf-8');
  } catch (error) {
    console.error('[Local Canvas Store Error]:', error);
  }
}

function deleteLocalCanvas(id: string) {
  try {
    ensureDataDir();
    const canvases = getLocalCanvases().filter((c) => c.id !== id);
    fs.writeFileSync(CANVASES_FILE, JSON.stringify(canvases, null, 2), 'utf-8');
  } catch (error) {
    console.error('[Local Canvas Store Delete Error]:', error);
  }
}

// Helpers to map DB Nodes & Edges to React Flow structure
function mapDbToReactFlow(dbCanvas: any): StoredCanvas {
  const nodes = (dbCanvas.nodes || []).map((n: any) => ({
    id: n.id,
    type: n.content?.rendererType || 'conceptNode',
    position: { x: n.positionX, y: n.positionY },
    width: n.width,
    height: n.height,
    data: {
      label: n.label,
      markdown: n.markdown || '',
      type: n.type,
      color: n.color || '#FF3D00',
      reminderAt: n.reminderAt ? n.reminderAt.toISOString() : null,
      parentId: n.parentId || null,
    },
  }));

  const edges = (dbCanvas.edges || []).map((e: any) => ({
    id: e.id,
    source: e.sourceId,
    target: e.targetId,
    label: e.label || '',
    animated: e.animated || false,
    type: e.edgeType.toLowerCase(),
  }));

  return {
    id: dbCanvas.id,
    userId: dbCanvas.userId,
    title: dbCanvas.title,
    description: dbCanvas.description,
    isPublic: dbCanvas.isPublic,
    viewportX: dbCanvas.viewportX,
    viewportY: dbCanvas.viewportY,
    zoom: dbCanvas.zoom,
    layoutEngine: dbCanvas.layoutEngine,
    nodes,
    edges,
    createdAt: dbCanvas.createdAt.toISOString(),
    updatedAt: dbCanvas.updatedAt.toISOString(),
  };
}

export async function getUserCanvases(userId: string): Promise<Omit<StoredCanvas, 'nodes' | 'edges'>[]> {
  if (!isDbDisabled()) {
    try {
      const dbCanvases = await prisma.canvas.findMany({
        where: { userId },
        orderBy: { updatedAt: 'desc' },
      });
      return dbCanvases.map((c) => ({
        id: c.id,
        userId: c.userId,
        title: c.title,
        description: c.description,
        isPublic: c.isPublic,
        viewportX: c.viewportX,
        viewportY: c.viewportY,
        zoom: c.zoom,
        layoutEngine: c.layoutEngine,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      }));
    } catch (error) {
      disableDbCircuitBreaker();
    }
  }

  const localCanvases = getLocalCanvases().filter((c) => c.userId === userId);
  return localCanvases.map(({ nodes, edges, ...rest }) => rest).sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export async function getCanvasById(id: string): Promise<StoredCanvas | null> {
  if (!isDbDisabled()) {
    try {
      const dbCanvas = await prisma.canvas.findUnique({
        where: { id },
        include: {
          nodes: true,
          edges: true,
        },
      });
      if (dbCanvas) {
        return mapDbToReactFlow(dbCanvas);
      }
    } catch (error) {
      disableDbCircuitBreaker();
    }
  }

  const localCanvases = getLocalCanvases();
  return localCanvases.find((c) => c.id === id) || null;
}

export async function createCanvas(data: {
  userId: string;
  title?: string;
  description?: string;
  nodes?: any[];
  edges?: any[];
}): Promise<StoredCanvas> {
  const id = `canvas_${Math.random().toString(36).slice(2, 10)}`;
  const now = new Date().toISOString();

  const newCanvas: StoredCanvas = {
    id,
    userId: data.userId,
    title: data.title || 'Untitled MindSpace',
    description: data.description || null,
    isPublic: false,
    viewportX: 0,
    viewportY: 0,
    zoom: 1,
    layoutEngine: 'layered',
    nodes: data.nodes || [],
    edges: data.edges || [],
    createdAt: now,
    updatedAt: now,
  };

  if (!isDbDisabled()) {
    try {
      const dbCanvas = await prisma.canvas.create({
        data: {
          id,
          userId: data.userId,
          title: newCanvas.title,
          description: newCanvas.description,
          viewportX: newCanvas.viewportX,
          viewportY: newCanvas.viewportY,
          zoom: newCanvas.zoom,
          layoutEngine: newCanvas.layoutEngine,
        },
      });

      // Insert any initial nodes / edges if passed
      if (data.nodes && data.nodes.length > 0) {
        const { nodes, edges = [] } = data;
        await prisma.$transaction((tx) => syncCanvasGraph(tx, id, nodes, edges), { timeout: 20000 });
      }

      newCanvas.id = dbCanvas.id;
    } catch (error) {
      console.warn('[DB Fallback]: Creating canvas in local JSON store.', (error as Error).message);
      disableDbCircuitBreaker();
    }
  }

  saveLocalCanvas(newCanvas);
  return newCanvas;
}

export async function updateCanvas(
  id: string,
  updates: Partial<{
    title: string;
    description: string | null;
    isPublic: boolean;
    viewportX: number;
    viewportY: number;
    zoom: number;
    layoutEngine: string;
    nodes: any[];
    edges: any[];
  }>
): Promise<StoredCanvas | null> {
  const existing = await getCanvasById(id);
  if (!existing) return null;

  const now = new Date().toISOString();
  const updatedCanvas: StoredCanvas = {
    ...existing,
    ...updates,
    updatedAt: now,
  };

  if (!isDbDisabled()) {
    try {
      await prisma.$transaction(async (tx) => {
        // Updating the canvas first locks its row, so saves from two clients run in turn.
        await tx.canvas.update({
          where: { id },
          data: {
            title: updates.title,
            description: updates.description,
            isPublic: updates.isPublic,
            viewportX: updates.viewportX,
            viewportY: updates.viewportY,
            zoom: updates.zoom,
            layoutEngine: updates.layoutEngine,
          },
        });

        // Sync nodes and edges if passed in updates
        if (updates.nodes !== undefined || updates.edges !== undefined) {
          const nextNodes = updates.nodes ?? existing.nodes;
          const nextEdges = updates.edges ?? existing.edges;
          await syncCanvasGraph(tx, id, nextNodes, nextEdges);
        }
      }, { timeout: 20000 });
    } catch (error) {
      console.warn('[DB Fallback]: Updating canvas in local JSON store.', (error as Error).message);
      disableDbCircuitBreaker();
    }
  }

  saveLocalCanvas(updatedCanvas);
  return updatedCanvas;
}

export async function removeCanvas(id: string): Promise<boolean> {
  if (!isDbDisabled()) {
    try {
      await prisma.canvas.delete({ where: { id } });
    } catch (error) {
      disableDbCircuitBreaker();
    }
  }
  deleteLocalCanvas(id);
  return true;
}

const NODE_TYPES = new Set<string>(Object.values(NodeType));
const EDGE_TYPES = new Set<string>(Object.values(EdgeType));

// Bring the stored nodes and edges in line with the React Flow state. Runs inside the
// caller's transaction, so a failed save leaves the previous graph in place.
async function syncCanvasGraph(
  tx: Prisma.TransactionClient,
  canvasId: string,
  clientNodes: any[],
  clientEdges: any[],
) {
  const nodeIds = new Set<string>(clientNodes.map((n) => n.id));

  await tx.edge.deleteMany({ where: { canvasId } });
  await tx.node.deleteMany({ where: { canvasId, id: { notIn: [...nodeIds] } } });
  // Update nodes in place: recreating them would drop their reminders and embeddings.
  const stored = new Set(
    (await tx.node.findMany({ where: { canvasId }, select: { id: true } })).map((n) => n.id),
  );

  const created: Prisma.NodeCreateManyInput[] = [];
  for (const n of clientNodes) {
    const fields = {
      type: NODE_TYPES.has(n.data?.type) ? (n.data.type as NodeType) : NodeType.CONCEPT,
      label: n.data?.label || '',
      markdown: n.data?.markdown || '',
      content: { rendererType: n.type || 'conceptNode' },
      positionX: n.position?.x ?? 0,
      positionY: n.position?.y ?? 0,
      width: n.width ?? null,
      height: n.height ?? null,
      color: n.data?.color || '#FF3D00',
      reminderAt: n.data?.reminderAt ? new Date(n.data.reminderAt) : null,
      parentId: null, // linked below, once every node exists
    };
    if (stored.has(n.id)) {
      await tx.node.update({ where: { id: n.id }, data: fields });
    } else {
      created.push({ id: n.id, canvasId, ...fields });
    }
  }
  await tx.node.createMany({ data: created });

  for (const n of clientNodes) {
    if (nodeIds.has(n.data?.parentId)) {
      await tx.node.update({ where: { id: n.id }, data: { parentId: n.data.parentId } });
    }
  }

  await tx.edge.createMany({
    data: clientEdges
      .filter((e) => nodeIds.has(e.source) && nodeIds.has(e.target))
      .map((e) => {
        const edgeType = String(e.type).toUpperCase();
        return {
          id: e.id,
          canvasId,
          sourceId: e.source,
          targetId: e.target,
          label: e.label || '',
          edgeType: EDGE_TYPES.has(edgeType) ? (edgeType as EdgeType) : EdgeType.SMOOTHSTEP,
          animated: e.animated || false,
        };
      }),
    skipDuplicates: true,
  });
}
