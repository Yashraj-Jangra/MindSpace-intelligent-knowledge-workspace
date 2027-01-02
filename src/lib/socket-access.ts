import type { Server, ServerOptions } from "socket.io";
import { z } from "zod";
import { COOKIE_NAME, verifySessionToken } from "./session-token";

const roomSchema = z.string().regex(/^(user|group|canvas):[^:\s]+$/);
const canvasIdSchema = z.string().min(1).regex(/^[^:\s]+$/);

interface RoomAccess {
  isConversationMember: (userId: string, conversationId: string) => Promise<boolean>;
  ownsCanvas: (userId: string, canvasId: string) => Promise<boolean>;
}

export function socketOriginOptions(allowedOrigins: readonly string[]): Partial<ServerOptions> {
  const origins = new Set(allowedOrigins.map((origin) => origin.trim()).filter(Boolean));
  const allowed = (origin: string | undefined) =>
    origin === undefined || origins.has(origin);

  return {
    cors: {
      origin: (origin, callback) => {
        if (allowed(origin)) callback(null, true);
        else callback(new Error("Not allowed by CORS"));
      },
      methods: ["GET", "POST"],
    },
    // CORS headers alone do not protect native WebSocket handshakes.
    allowRequest: (request, callback) => {
      const ok = allowed(request.headers.origin);
      callback(ok ? null : "Not allowed by CORS", ok);
    },
  };
}

function sessionUserId(cookieHeader: string | undefined, authToken: unknown): string | null {
  const prefix = `${COOKIE_NAME}=`;
  const cookie = cookieHeader?.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(prefix));
  const token = cookie ? cookie.slice(prefix.length) : authToken;
  if (typeof token !== "string" || !token) return null;
  const session = verifySessionToken(token);
  return typeof session?.id === "string" && session.id.length > 0 ? session.id : null;
}

function reply(respond: unknown, ok: boolean) {
  if (typeof respond === "function") respond({ ok });
}

export function registerSocketAccess(io: Server, access: RoomAccess) {
  io.use((socket, next) => {
    const userId = sessionUserId(socket.handshake.headers.cookie, socket.handshake.auth?.token);
    if (!userId) return next(new Error("Unauthorized"));
    socket.data.userId = userId;
    next();
  });

  io.on("connection", (socket) => {
    const userId: string = socket.data.userId;

    socket.on("join-room", async (value: unknown, respond: unknown) => {
      const room = roomSchema.safeParse(value);
      if (!room.success) return reply(respond, false);
      const [kind, id] = room.data.split(":");
      try {
        // Canvas subscriptions must use the dedicated authorized handler.
        const permitted = kind === "user" ? id === userId
          : kind === "group" && await access.isConversationMember(userId, id);
        if (!permitted || !socket.connected) return reply(respond, false);
        await socket.join(room.data);
        reply(respond, true);
      } catch {
        reply(respond, false);
      }
    });

    socket.on("leave-room", (value: unknown) => {
      const room = roomSchema.safeParse(value);
      if (room.success) socket.leave(room.data);
    });

    socket.on("canvas:join", async (value: unknown, respond: unknown) => {
      const id = canvasIdSchema.safeParse(value);
      if (!id.success) return reply(respond, false);
      try {
        if (!(await access.ownsCanvas(userId, id.data)) || !socket.connected) {
          return reply(respond, false);
        }
        await socket.join(`canvas:${id.data}`);
        socket.to(`canvas:${id.data}`).emit("canvas:peer-joined", { canvasId: id.data });
        reply(respond, true);
      } catch {
        reply(respond, false);
      }
    });
  });
}
