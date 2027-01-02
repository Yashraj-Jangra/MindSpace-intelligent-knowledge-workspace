import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type AddressInfo, type Socket } from "node:net";

// A minimal stand-in that answers just the commands ioredis and the limiter send
const commands: string[] = [];
const sockets: Socket[] = [];
const server = createServer((socket) => {
  sockets.push(socket);
  socket.on("data", (data) => {
    const names = [...data.toString().matchAll(/\*\d+\r\n\$\d+\r\n([a-z]+)\r\n/gi)];
    for (const [, name] of names) {
      const command = name.toLowerCase();
      commands.push(command);
      if (command === "info") socket.write("$9\r\nloading:0\r\n");
      else if (command === "zcard") socket.write(":7\r\n");
      else if (command.startsWith("z") || command === "expire") socket.write(":1\r\n");
      else socket.write("+OK\r\n");
    }
  });
});

let disconnect = () => {};

after(() => {
  disconnect();
  for (const socket of sockets) socket.destroy();
  server.close();
});

test("the first request connects the lazy client and counts in Redis", async () => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  process.env.REDIS_URL = `redis://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const { redis } = await import("../lib/redis");
  const { checkRateLimit } = await import("../lib/rate-limit");
  disconnect = () => redis.disconnect();

  assert.equal(redis.status, "wait");
  const result = await checkRateLimit({ identifier: "test:redis", limit: 5 });

  assert.ok(commands.includes("zadd"));
  assert.equal(result.success, false, "count of 7 comes from the Redis stand-in");
});
