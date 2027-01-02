import { test, describe, after } from "node:test";
import assert from "node:assert/strict";
import { POST as login } from "../app/api/auth/login/route";
import { POST as register } from "../app/api/auth/register/route";
import { checkRateLimit, RATE_LIMITS } from "../lib/rate-limit";
import { redis } from "../lib/redis";

// Allowed requests send an invalid body, so they stop at validation (400)
// before touching user storage.
function post(ip: string, body: unknown = {}): Request {
  return new Request("http://localhost/api/auth", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
}

const LOGIN_BLOCKED = { error: "Too many login attempts. Please try again later." };

after(() => {
  redis.disconnect();
});

describe("auth route guards", () => {
  test("login blocks the sixth request from one IP without reading the body", async () => {
    for (let i = 0; i < 5; i++) {
      assert.equal((await login(post("192.0.2.1"))).status, 400);
    }
    const req = post("192.0.2.1");
    const res = await login(req);

    assert.equal(res.status, 429);
    assert.equal(res.headers.get("Retry-After"), "60");
    assert.deepEqual(await res.json(), LOGIN_BLOCKED);
    assert.equal(req.bodyUsed, false);
  });

  test("login limits a normalized email across different IPs", async () => {
    const { identifier, limit, windowSeconds } = RATE_LIMITS.loginEmail;
    for (let i = 0; i < limit; i++) {
      await checkRateLimit({ identifier: identifier("victim@example.com"), limit, windowSeconds });
    }

    const res = await login(post("192.0.2.2", { email: "  Victim@Example.com ", password: "x" }));

    assert.equal(res.status, 429);
    assert.equal(res.headers.get("Retry-After"), "900");
    // Same message as the IP limit, so nothing is revealed about the account
    assert.deepEqual(await res.json(), LOGIN_BLOCKED);
  });

  test("register blocks the sixth request from one IP for an hour", async () => {
    for (let i = 0; i < 5; i++) {
      assert.equal((await register(post("192.0.2.3"))).status, 400);
    }
    const req = post("192.0.2.3");
    const res = await register(req);

    assert.equal(res.status, 429);
    assert.equal(res.headers.get("Retry-After"), "3600");
    assert.equal(req.bodyUsed, false);
  });
});
