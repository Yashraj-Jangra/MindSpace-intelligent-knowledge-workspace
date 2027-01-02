// Production web server: `next start` plus the same client-IP handling as server.ts.
import { createServer } from "node:http";
import { parseArgs } from "node:util";
import { normalizeForwardedHeaders } from "../src/lib/forwarded-headers.mjs";

process.env.NODE_ENV = "production";

const { values } = parseArgs({
  options: {
    port: { type: "string", short: "p", default: process.env.PORT || "3000" },
    hostname: { type: "string", short: "H", default: "0.0.0.0" },
  },
});
const port = Number(values.port);
const { hostname } = values;

const { default: next } = await import("next");
const app = next({ dev: false, hostname, port });
const handle = app.getRequestHandler();
await app.prepare();

createServer((req, res) => {
  normalizeForwardedHeaders(req.headers, req.socket.remoteAddress);
  handle(req, res);
}).listen(port, hostname, () => {
  console.log(`> Ready on http://localhost:${port}`);
});
