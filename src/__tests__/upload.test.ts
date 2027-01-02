import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Module from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { unstable_getResponseFromNextConfig } from 'next/experimental/testing/server';
import nextConfig from '../../next.config.mjs';

// Same approach as convert-canvas.test.ts: replace the session and settings
// modules before loading the route. File writes are real, in a temp folder.
function stub(id: string, exports: object) {
  const file = require.resolve(id);
  const replacement = new Module(file);
  replacement.exports = exports;
  replacement.loaded = true;
  require.cache[file] = replacement;
}

let userId: string | null = 'alice';
let limitMb: string | null = '1';
stub('../lib/session', {
  getSessionFromCookie: async () => (userId ? { id: userId } : null),
});
stub('../lib/settings', {
  getSystemSetting: async (key: string) => key === 'USER_STORAGE_LIMIT_MB' ? limitMb : null,
});

const { POST } = require('../app/api/upload/route') as typeof import('../app/api/upload/route');

const MB = 1024 * 1024;
const originalCwd = process.cwd();
const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mindspace-upload-'));
const uploads = path.join(workDir, 'public', 'uploads');
process.chdir(workDir);

after(() => {
  process.chdir(originalCwd);
  fs.rmSync(workDir, { recursive: true, force: true });
});

beforeEach(() => {
  userId = 'alice';
  limitMb = '1';
  fs.rmSync(uploads, { recursive: true, force: true });
});

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function png(size = 64) {
  const data = new Uint8Array(size);
  data.set(PNG_SIGNATURE);
  return data;
}

function upload(content: BlobPart | null, type = 'image/png', name = 'photo.png') {
  const body = new FormData();
  if (content !== null) body.append('file', new File([content], name, { type }));
  return POST(new Request('http://localhost/api/upload', { method: 'POST', body }));
}

function savedFiles() {
  if (!fs.existsSync(uploads)) return [];
  return fs.readdirSync(uploads, { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
}

async function assertRejected(res: Response, status: number, message: RegExp) {
  assert.equal(res.status, status);
  assert.match((await res.json()).error, message);
  assert.equal(savedFiles().length, 0);
}

test('rejects an upload without a session', async () => {
  userId = null;
  await assertRejected(await upload(png()), 401, /unauthorized/i);
});

test('rejects a request without a file', async () => {
  await assertRejected(await upload(null), 400, /no file/i);
});

test('rejects a text field sent in place of a file', async () => {
  const body = new FormData();
  body.append('file', 'not a file');
  const res = await POST(new Request('http://localhost/api/upload', { method: 'POST', body }));
  await assertRejected(res, 400, /no file/i);
});

test('rejects a file over 15MB', async () => {
  limitMb = '100';
  await assertRejected(await upload(png(15 * MB + 1)), 400, /15MB/);
});

for (const type of ['', 'text/html', 'application/octet-stream', 'constructor']) {
  test(`rejects the type ${JSON.stringify(type)}`, async () => {
    await assertRejected(await upload(png(), type), 400, /unsupported file type/i);
  });
}

const html = '<!doctype html><script>alert(1)</script>';
for (const type of ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml', 'application/pdf']) {
  test(`rejects HTML labelled as ${type}`, async () => {
    await assertRejected(await upload(html, type), 400, /does not match/i);
  });
}

test('rejects binary data labelled as text', async () => {
  await assertRejected(await upload(png(), 'text/plain'), 400, /does not match/i);
});

const samples: [string, string, BlobPart][] = [
  ['image/jpeg', 'jpg', new Uint8Array([0xff, 0xd8, 0xff, 0xe0])],
  ['image/png', 'png', png()],
  ['image/webp', 'webp', 'RIFF\x04\x00\x00\x00WEBPVP8 '],
  ['image/gif', 'gif', 'GIF89a'],
  ['image/svg+xml', 'svg', '<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"/>'],
  ['application/pdf', 'pdf', '%PDF-1.7\n'],
  ['text/plain', 'txt', 'hello'],
  ['text/markdown', 'md', '# hello'],
];
for (const [type, ext, content] of samples) {
  test(`saves ${type} as .${ext}, whatever the original filename says`, async () => {
    const res = await upload(content, type, '../../evil.html');
    assert.equal(res.status, 200);

    const { url, size } = await res.json();
    assert.match(url, new RegExp(`^/uploads/alice/[0-9a-f-]{36}\\.${ext}$`));
    assert.deepEqual(
      fs.readFileSync(path.join(workDir, 'public', url)),
      Buffer.from(await new Blob([content]).arrayBuffer()),
    );
    assert.equal(fs.statSync(path.join(workDir, 'public', url)).size, size);
    assert.equal(savedFiles().length, 1);
  });
}

test('accepts a file that exactly fills the quota and rejects the next byte', async () => {
  assert.equal((await upload(png(MB))).status, 200);

  const res = await upload('x', 'text/plain');
  assert.equal(res.status, 413);
  assert.match((await res.json()).error, /storage limit.*1 ?MB/i);
  assert.equal(savedFiles().length, 1);
});

test('rejects a file larger than the whole quota and leaves nothing behind', async () => {
  await assertRejected(await upload(png(MB + 1)), 413, /storage limit/i);
});

test('parallel uploads never exceed the quota, and use all of it', async () => {
  const size = MB / 4;
  const results = await Promise.all(Array.from({ length: 12 }, () => upload(png(size))));

  assert.equal(results.filter((r) => r.status === 200).length, 4);
  assert.equal(results.filter((r) => r.status === 413).length, 8);
  assert.equal(savedFiles().length, 4);

  const urls = await Promise.all(results.filter((r) => r.ok).map(async (r) => (await r.json()).url));
  assert.equal(new Set(urls).size, 4);
});

test('counts each user separately', async () => {
  assert.equal((await upload(png(MB))).status, 200);
  userId = 'bob';
  assert.equal((await upload(png(MB))).status, 200);
});

test('keeps older uploads in the shared folder and does not charge them to anyone', async () => {
  fs.mkdirSync(uploads, { recursive: true });
  const legacy = path.join(uploads, '1784783289597_photo.jpg');
  fs.writeFileSync(legacy, png(2 * MB));

  assert.equal((await upload(png(MB))).status, 200);
  assert.equal(fs.statSync(legacy).size, 2 * MB);
});

test('a limit of 0 blocks uploads', async () => {
  limitMb = '0';
  await assertRejected(await upload(png()), 413, /storage limit/i);
});

for (const value of [null, '', 'abc', '-5']) {
  test(`falls back to 100MB when the limit is ${JSON.stringify(value)}`, async () => {
    limitMb = value;
    assert.equal((await upload(png(2 * MB))).status, 200);
  });
}

const headersFor = (pathname: string) =>
  unstable_getResponseFromNextConfig({ url: `http://localhost${pathname}`, nextConfig })
    .then((res) => res.headers);

for (const pathname of [
  '/uploads/alice/drawing.svg',
  '/uploads/1784783289597_photo.jpg', // saved before per-user folders
  '/%75ploads/alice/drawing.svg',
  '/uploads%2Falice/drawing.svg',
  '/uploads%2Falice%2Fdrawing.svg',
  '/x/..%2Fuploads/alice/drawing.svg',
  '/x/..%5Cuploads/alice/drawing.svg',
]) {
  test(`serves ${pathname} with headers that stop scripts`, async () => {
    const headers = await headersFor(pathname);
    assert.equal(headers.get('Content-Disposition'), 'attachment');
    assert.equal(headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(
      headers.get('Content-Security-Policy'),
      "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    );
  });
}

for (const pathname of ['/', '/notes/abc', '/notes/a%20b', '/api/upload']) {
  test(`leaves ${pathname} without the upload headers`, async () => {
    assert.equal((await headersFor(pathname)).get('Content-Disposition'), null);
  });
}
