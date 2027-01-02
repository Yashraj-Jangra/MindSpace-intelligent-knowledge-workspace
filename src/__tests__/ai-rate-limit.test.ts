import { test, describe, after, mock } from "node:test";
import assert from "node:assert/strict";
// The CommonJS module object, so cookies() can be stubbed
const nextHeaders = require("next/headers") as typeof import("next/headers");
import { POST as copilot } from "../app/api/nodes/copilot/route";
import { POST as expand } from "../app/api/nodes/expand/route";
import { POST as ragSearch } from "../app/api/rag/search/route";
import { createSessionToken } from "../lib/session-token";
import { redis } from "../lib/redis";

// Allowed requests send an empty body, so they stop at validation (400)
// before any database write or OpenAI call.
function post(ip = "192.0.2.10"): Request {
  return new Request("http://localhost/api/ai", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
    body: "{}",
  });
}

function signInAs(id: string) {
  const token = createSessionToken({ id, email: `${id}@example.com`, role: "USER" });
  const store = { get: () => ({ value: token }) };
  mock.method(nextHeaders, "cookies", async () => store);
}

async function assertBlocksAfter15(handler: (req: Request) => Promise<Response>) {
  for (let i = 0; i < 15; i++) {
    assert.equal((await handler(post())).status, 400, `request ${i + 1}`);
  }
  const req = post();
  const res = await handler(req);

  assert.equal(res.status, 429);
  assert.equal(res.headers.get("Retry-After"), "60");
  assert.deepEqual(await res.json(), {
    error: "Rate limit exceeded for AI requests. Please wait a moment.",
  });
  assert.equal(req.bodyUsed, false);
}

after(() => {
  mock.restoreAll();
  redis.disconnect();
});

describe("AI route guards", () => {
  test("copilot limits each user to 15 requests a minute", async () => {
    signInAs("rl-user-a");
    await assertBlocksAfter15(copilot);

    // Another user on the same IP has a separate budget
    signInAs("rl-user-b");
    assert.equal((await copilot(post())).status, 400);
  });

  test("expand limits each user to 15 requests a minute", async () => {
    signInAs("rl-user-c");
    await assertBlocksAfter15(expand);
  });

  test("RAG search limits each IP to 15 requests a minute", async () => {
    await assertBlocksAfter15(ragSearch);
    assert.equal((await ragSearch(post("192.0.2.11"))).status, 400);
  });
});
