import { test } from "node:test";
import assert from "node:assert/strict";
import { describeApiError } from "../lib/api-error";

test("adds retry guidance to a 429", async () => {
  const res = new Response(JSON.stringify({ error: "Slow down." }), {
    status: 429,
    headers: { "Retry-After": "60" },
  });
  assert.equal(await describeApiError(res, "Failed"), "Slow down. Try again in 1 minute(s).");
});

test("falls back when the body is not JSON", async () => {
  const res = new Response("oops", { status: 500 });
  assert.equal(await describeApiError(res, "Failed"), "Failed");
});
