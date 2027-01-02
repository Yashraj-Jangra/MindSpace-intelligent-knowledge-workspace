import fs from "fs";
import path from "path";

interface UploadType {
  /** Extension the file is saved with, so it never comes from the user. */
  ext: string;
  matches: (data: Buffer) => boolean;
}

const startsWith = (signature: string) => (data: Buffer) =>
  data.subarray(0, signature.length).toString("latin1") === signature;
const isText = (data: Buffer) => !data.includes(0);

/** Every file type /api/upload accepts, and how to check its content. */
export const UPLOAD_TYPES = new Map<string, UploadType>([
  ["image/jpeg", { ext: "jpg", matches: startsWith("\xff\xd8\xff") }],
  ["image/png", { ext: "png", matches: startsWith("\x89PNG\r\n\x1a\n") }],
  ["image/gif", { ext: "gif", matches: startsWith("GIF8") }],
  [
    "image/webp",
    {
      ext: "webp",
      matches: (data) =>
        startsWith("RIFF")(data) && startsWith("WEBP")(data.subarray(8)),
    },
  ],
  // Scripts inside an SVG are not removed here. The /uploads headers in
  // next.config.mjs stop them from running.
  [
    "image/svg+xml",
    {
      ext: "svg",
      matches: (data) => isText(data) && /<svg[\s/>]/.test(data.toString()),
    },
  ],
  ["application/pdf", { ext: "pdf", matches: startsWith("%PDF-") }],
  ["text/plain", { ext: "txt", matches: isText }],
  ["text/markdown", { ext: "md", matches: isText }],
]);

/**
 * Writes the file, then keeps it only if the folder still fits in limitBytes.
 * Returns false when it does not fit.
 *
 * There is no await between the write and the check, so parallel requests in
 * one process cannot interleave. Measuring after the write also keeps the limit
 * safe when several processes share the folder: the last one to finish writing
 * always sees every other file.
 */
export function saveWithinQuota(
  dir: string,
  filename: string,
  data: Buffer,
  limitBytes: number,
): boolean {
  const filePath = path.join(dir, filename);
  let fits = false;
  fs.mkdirSync(dir, { recursive: true });
  try {
    fs.writeFileSync(filePath, data);
    fits = folderSize(dir) <= limitBytes;
    return fits;
  } finally {
    if (!fits) fs.rmSync(filePath, { force: true });
  }
}

// Reads every file size on each upload. Store a running total per
// user if folders grow to many thousands of files.
function folderSize(dir: string): number {
  return fs
    .readdirSync(dir)
    .reduce(
      (total, name) =>
        total +
        (fs.statSync(path.join(dir, name), { throwIfNoEntry: false })?.size ?? 0),
      0,
    );
}
