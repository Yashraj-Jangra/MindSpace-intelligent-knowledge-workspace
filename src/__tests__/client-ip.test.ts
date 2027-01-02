import { test, describe, afterEach } from "node:test";
import assert from "node:assert/strict";
import { getClientIp, normalizeForwardedHeaders } from "../lib/client-ip";

function reqWith(headers: Record<string, string>): Request {
  return new Request("http://localhost/api/test", { headers });
}

afterEach(() => {
  delete process.env.TRUSTED_PROXY_HOPS;
});

describe("getClientIp", () => {
  test("takes the rightmost entry, ignoring client-supplied ones", () => {
    assert.equal(getClientIp(reqWith({ "x-forwarded-for": "1.1.1.1, 203.0.113.5" })), "203.0.113.5");
  });

  test("counts trusted hops from the right", () => {
    process.env.TRUSTED_PROXY_HOPS = "2";
    const req = reqWith({ "x-forwarded-for": "1.1.1.1, 203.0.113.5, 10.0.0.1" });
    assert.equal(getClientIp(req), "203.0.113.5");
  });

  test("returns 'unknown' when the chain is shorter than the trusted hops", () => {
    process.env.TRUSTED_PROXY_HOPS = "2";
    assert.equal(getClientIp(reqWith({ "x-forwarded-for": "1.1.1.1" })), "unknown");
  });

  test("reads x-real-ip only behind a trusted proxy", () => {
    const req = reqWith({ "x-real-ip": "198.51.100.7" });
    assert.equal(getClientIp(req), "unknown");
    process.env.TRUSTED_PROXY_HOPS = "1";
    assert.equal(getClientIp(req), "198.51.100.7");
  });

  test("returns 'unknown' when no proxy headers are present", () => {
    assert.equal(getClientIp(reqWith({})), "unknown");
  });
});

describe("normalizeForwardedHeaders", () => {
  test("overwrites spoofed headers with the socket address on direct access", () => {
    const headers = { "x-forwarded-for": "1.1.1.1", "x-real-ip": "2.2.2.2" };
    normalizeForwardedHeaders(headers, "203.0.113.5");
    assert.deepEqual(headers, { "x-forwarded-for": "203.0.113.5" });
  });

  test("leaves headers alone behind a trusted proxy", () => {
    process.env.TRUSTED_PROXY_HOPS = "1";
    const headers = { "x-forwarded-for": "203.0.113.5" };
    normalizeForwardedHeaders(headers, "10.0.0.1");
    assert.deepEqual(headers, { "x-forwarded-for": "203.0.113.5" });
  });
});
