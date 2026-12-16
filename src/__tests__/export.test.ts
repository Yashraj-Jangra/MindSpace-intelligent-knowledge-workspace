import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { exportToPng } from "../lib/export";

describe("exportToPng", () => {
  test("revokes object URL and invokes onError when image fails to decode", () => {
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    const originalImage = globalThis.Image;
    const originalConsoleError = console.error;

    const revokedUrls: string[] = [];
    const createdUrl = "blob:mindspace-test-svg";
    let capturedImg: MockImage | null = null;

    class MockImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      width = 800;
      height = 600;
      src = "";

      constructor() {
        capturedImg = this;
      }
    }

    try {
      URL.createObjectURL = () => createdUrl;
      URL.revokeObjectURL = (url: string) => {
        revokedUrls.push(url);
      };
      (globalThis as unknown as { Image: typeof MockImage }).Image = MockImage;
      console.error = () => {};

      const errors: Error[] = [];
      exportToPng("Test Graph", [], [], (err) => errors.push(err));

      assert.ok(capturedImg, "Image should be instantiated");
      const img = capturedImg as MockImage;
      assert.equal(img.src, createdUrl);
      assert.equal(typeof img.onerror, "function");

      img.onerror!();

      assert.deepEqual(revokedUrls, [createdUrl]);
      assert.equal(errors.length, 1);
      assert.match(errors[0].message, /Failed to export PNG/i);
    } finally {
      URL.createObjectURL = originalCreateObjectURL;
      URL.revokeObjectURL = originalRevokeObjectURL;
      globalThis.Image = originalImage;
      console.error = originalConsoleError;
    }
  });

  test("falls back to window.alert when no onError callback is provided", () => {
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    const originalImage = globalThis.Image;
    const originalWindow = (globalThis as unknown as { window?: unknown }).window;
    const originalConsoleError = console.error;

    const revokedUrls: string[] = [];
    const alerts: string[] = [];
    const createdUrl = "blob:mindspace-test-alert";
    let capturedImg: MockImage | null = null;

    class MockImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      src = "";

      constructor() {
        capturedImg = this;
      }
    }

    try {
      URL.createObjectURL = () => createdUrl;
      URL.revokeObjectURL = (url: string) => {
        revokedUrls.push(url);
      };
      (globalThis as unknown as { Image: typeof MockImage }).Image = MockImage;
      (globalThis as unknown as { window: { alert: (msg: string) => void } }).window = {
        alert: (msg: string) => alerts.push(msg),
      };
      console.error = () => {};

      exportToPng("Test Graph", [], []);

      assert.ok(capturedImg);
      (capturedImg as MockImage).onerror!();

      assert.deepEqual(revokedUrls, [createdUrl]);
      assert.equal(alerts.length, 1);
      assert.match(alerts[0], /Failed to export PNG/i);
    } finally {
      URL.createObjectURL = originalCreateObjectURL;
      URL.revokeObjectURL = originalRevokeObjectURL;
      globalThis.Image = originalImage;
      (globalThis as unknown as { window?: unknown }).window = originalWindow;
      console.error = originalConsoleError;
    }
  });
});
