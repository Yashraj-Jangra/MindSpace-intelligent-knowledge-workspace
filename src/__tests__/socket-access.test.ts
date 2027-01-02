import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { test } from "node:test";
import { Server } from "socket.io";
import { io as connect, type Socket } from "socket.io-client";
import { registerSocketAccess, socketOriginOptions } from "../lib/socket-access";
import { COOKIE_NAME, createSessionToken } from "../lib/session-token";

const trustedOrigin = "http://localhost:3000";
const aliceToken = createSessionToken({ id: "alice", email: "alice@example.test", role: "USER" });

test("socket authentication, origin checks and private room authorization", async () => {
  const server = createServer();
  const io = new Server(server, socketOriginOptions([trustedOrigin]));
  registerSocketAccess(io, {
    isConversationMember: async (userId, conversationId) => {
      if (conversationId === "unavailable") throw new Error("storage unavailable");
      return userId === "alice" && conversationId === "shared";
    },
    ownsCanvas: async (userId, canvasId) => userId === "alice" && canvasId === "owned",
  });
  const clients: Socket[] = [];
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const url = `http://127.0.0.1:${address.port}`;

    function client({
      cookie,
      token,
      origin = trustedOrigin,
      transport = "websocket",
    }: {
      cookie?: string;
      token?: string;
      origin?: string | null;
      transport?: "websocket" | "polling";
    } = {}) {
      const socket = connect(url, {
        autoConnect: false,
        forceNew: true,
        reconnection: false,
        timeout: 2000,
        transports: [transport],
        auth: token ? { token } : {},
        extraHeaders: {
          ...(origin !== null ? { Origin: origin } : {}),
          ...(cookie ? { Cookie: cookie } : {}),
        },
      });
      clients.push(socket);
      return socket;
    }

    async function reject(socket: Socket) {
      const failure = new Promise<void>((resolve, reject) => {
        socket.once("connect", () => reject(new Error("unexpected connection")));
        socket.once("connect_error", () => resolve());
      });
      socket.connect();
      await failure;
      assert.equal(socket.connected, false);
    }

    async function accept(socket: Socket) {
      const connection = new Promise<void>((resolve, reject) => {
        socket.once("connect", () => resolve());
        socket.once("connect_error", reject);
      });
      socket.connect();
      await connection;
    }

    await reject(client());
    await reject(client({ token: "not-a-signed-token" }));
    await reject(client({ cookie: `${COOKIE_NAME}=invalid` }));
    await reject(client({ token: aliceToken, origin: "http://localhost.attacker.test" }));
    await reject(client({ token: aliceToken, origin: "https://attacker.test", transport: "polling" }));
    await reject(client({ token: aliceToken, origin: "null" }));
    await reject(client({ origin: null }));

    const alice = client({ cookie: `other=value; ${COOKIE_NAME}=${aliceToken}` });
    await accept(alice);
    const id = alice.id;
    assert.ok(id);
    async function join(room: unknown, allowed: boolean, event = "join-room") {
      assert.deepEqual(await alice.timeout(2000).emitWithAck(event, room), { ok: allowed });
      if (typeof room === "string" && event === "join-room") {
        assert.equal(io.sockets.adapter.rooms.get(room)?.has(id!) ?? false, allowed);
      }
    }
    await join("user:alice", true);
    await join("user:bob", false);
    await join(["user:bob", "user:alice"], false);
    await join("group:shared", true);
    await join("group:private", false);
    await join("group:unavailable", false);
    await join("unknown:shared", false);
    await join("canvas:owned", false);
    await join("other", false, "canvas:join");
    await join("owned", true, "canvas:join");
    assert.ok(io.sockets.adapter.rooms.get("canvas:owned")?.has(id));

    const tokenClient = client({ token: aliceToken, origin: null });
    await accept(tokenClient);
    assert.deepEqual(await tokenClient.timeout(2000).emitWithAck("join-room", "user:alice"), { ok: true });
    const pollingClient = client({ token: aliceToken, transport: "polling" });
    await accept(pollingClient);
  } finally {
    clients.forEach((socket) => socket.disconnect());
    await io.close();
  }
});
