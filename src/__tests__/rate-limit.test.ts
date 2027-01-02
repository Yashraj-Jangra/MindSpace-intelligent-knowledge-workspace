import { test, describe, after, mock } from "node:test";
import assert from "node:assert/strict";
import { checkRateLimit, rateLimitResponse } from "../lib/rate-limit";
import { redis } from "../lib/redis";

// No Redis runs in tests, so checkRateLimit uses its in-memory path.
// Unique identifiers per test keep runs from colliding.
const uniq = (label: string) => `test:${label}:${Date.now()}:${Math.random()}`;

describe("checkRateLimit (in-memory path)", () => {
  test("allows calls up to the limit, then blocks", async () => {
    const identifier = uniq("limit");
    const results = [];
    for (let i = 0; i < 6; i++) {
      results.push(await checkRateLimit({ identifier, limit: 5, windowSeconds: 60 }));
    }

    for (let i = 0; i < 5; i++) {
      assert.equal(results[i].success, true, `call ${i + 1} should succeed`);
    }
    assert.equal(results[5].success, false, "call 6 should be blocked");
    assert.equal(results[5].remaining, 0);
  });

  test("counts different identifiers separately", async () => {
    const a = uniq("a");
    const b = uniq("b");
    for (let i = 0; i < 5; i++) {
      await checkRateLimit({ identifier: a, limit: 5, windowSeconds: 60 });
    }
    const blockedA = await checkRateLimit({ identifier: a, limit: 5, windowSeconds: 60 });
    const firstB = await checkRateLimit({ identifier: b, limit: 5, windowSeconds: 60 });

    assert.equal(blockedA.success, false);
    assert.equal(firstB.success, true);
  });
});

describe("in-memory cleanup", () => {
  test("short-window traffic does not reset a long-window counter", async () => {
    let now = Date.now();
    const clock = mock.method(Date, "now", () => now);
    try {
      const identifier = uniq("long");
      await checkRateLimit({ identifier, limit: 1, windowSeconds: 3600 });

      now += 5 * 60 * 1000;
      // Push the cache past the cleanup threshold with 60 s entries
      for (let i = 0; i <= 2000; i++) {
        await checkRateLimit({ identifier: uniq(`short${i}`), limit: 5, windowSeconds: 60 });
      }

      const again = await checkRateLimit({ identifier, limit: 1, windowSeconds: 3600 });
      assert.equal(again.success, false);
    } finally {
      clock.mock.restore();
    }
  });
});

describe("rateLimitResponse", () => {
  test("returns 429 with Retry-After and the error body", async () => {
    const res = rateLimitResponse(
      { success: false, limit: 5, remaining: 0, resetSeconds: 60 },
      "msg",
    );

    assert.equal(res.status, 429);
    assert.equal(res.headers.get("Retry-After"), "60");
    assert.deepEqual(await res.json(), { error: "msg" });
  });
});

after(async () => {
  // Let the test process exit if the lazy Redis client was touched
  redis.disconnect();
});
