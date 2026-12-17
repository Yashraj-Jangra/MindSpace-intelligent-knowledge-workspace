import { test, describe, mock } from "node:test";
import assert from "node:assert/strict";
import { createSessionToken, verifySessionToken } from "../lib/session";

describe("Session Management", () => {
  describe("createSessionToken", () => {
    test("creates a valid token", () => {
      const user = {
        id: "usr_123",
        email: "test@example.com",
        name: "Test User",
        role: "USER" as const,
        image: null,
      };

      const token = createSessionToken(user);
      assert.ok(typeof token === "string");
      assert.ok(token.length > 0);
    });
  });

  describe("verifySessionToken", () => {
    test("verifies a valid token", () => {
      const user = {
        id: "usr_123",
        email: "test@example.com",
        name: "Test User",
        role: "USER" as const,
        image: null,
      };

      const token = createSessionToken(user);
      const decoded = verifySessionToken(token);
      // JWT adds iat and exp fields, so check only the user fields
      assert.ok(decoded !== null);
      assert.equal(decoded?.id, user.id);
      assert.equal(decoded?.email, user.email);
      assert.equal(decoded?.name, user.name);
      assert.equal(decoded?.role, user.role);
      assert.equal(decoded?.image, user.image);
    });

    test("returns null for invalid token", () => {
      const decoded = verifySessionToken("invalid-token");
      assert.equal(decoded, null);
    });

    test("returns null for empty token", () => {
      const decoded = verifySessionToken("");
      assert.equal(decoded, null);
    });
  });
});