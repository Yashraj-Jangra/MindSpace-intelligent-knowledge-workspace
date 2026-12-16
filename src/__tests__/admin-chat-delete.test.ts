import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { disableDbCircuitBreaker } from "../lib/db";
import {
  createChatMessage,
  getConversationMessages,
  adminDeleteChatMessage,
} from "../lib/chat-storage";

describe("adminDeleteChatMessage (local fallback store)", () => {
  test("removes message from local store and returns id and conversationId", async () => {
    const dataDir = path.join(process.cwd(), ".data");
    const chatFile = path.join(dataDir, "chat.json");
    const hadFile = fs.existsSync(chatFile);
    const originalContent = hadFile ? fs.readFileSync(chatFile, "utf-8") : null;

    disableDbCircuitBreaker();

    try {
      const convId = `conv_test_${Date.now()}`;
      const created = await createChatMessage(convId, "user_1", "Hello world");

      const before = await getConversationMessages(convId);
      assert.equal(before.length, 1);
      assert.equal(before[0].id, created.id);

      const deleted = await adminDeleteChatMessage(created.id);
      assert.deepEqual(deleted, { id: created.id, conversationId: convId });

      const after = await getConversationMessages(convId);
      assert.equal(after.length, 0);

      const missing = await adminDeleteChatMessage("nonexistent_message_id");
      assert.equal(missing, null);
    } finally {
      if (hadFile && originalContent !== null) {
        fs.writeFileSync(chatFile, originalContent, "utf-8");
      } else if (fs.existsSync(chatFile)) {
        fs.unlinkSync(chatFile);
      }
    }
  });
});
