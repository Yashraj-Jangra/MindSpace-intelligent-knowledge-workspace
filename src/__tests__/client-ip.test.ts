import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { getClientIp } from "../lib/client-ip";

function reqWith(headers: Record<string, string>): Request {
  return new Request("http://localhost/api/test", { headers });
}

describe("getClientIp", () => {
  test("uses the first hop of x-forwarded-for", () => {
    const ip = getClientIp(reqWith({ "x-forwarded-for": "203.0.113.5, 10.0.0.1" }));
    assert.equal(ip, "203.0.113.5");
  });

  test("falls back to x-real-ip when only it is present", () => {
    const ip = getClientIp(reqWith({ "x-real-ip": "198.51.100.7" }));
    assert.equal(ip, "198.51.100.7");
  });

  test("falls back to x-real-ip when x-forwarded-for is empty", () => {
    const ip = getClientIp(reqWith({ "x-forwarded-for": "  ", "x-real-ip": "198.51.100.7" }));
    assert.equal(ip, "198.51.100.7");
  });

  test("returns 'unknown' when no proxy headers are present", () => {
    assert.equal(getClientIp(reqWith({})), "unknown");
  });
});
