import { NextResponse } from "next/server";
import path from "path";
import { z } from "zod";
import { getSessionFromCookie } from "@/lib/session";
import { getSystemSetting } from "@/lib/settings";
import { saveWithinQuota, UPLOAD_TYPES } from "@/lib/uploads";

const MAX_FILE_SIZE = 15 * 1024 * 1024; // 15 MB
const DEFAULT_STORAGE_LIMIT_MB = 100;

export async function POST(req: Request) {
  try {
    const session = await getSessionFromCookie();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const formData = await req.formData();
    const parsed = z.instanceof(File).safeParse(formData.get("file"));

    if (!parsed.success) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }
    const file = parsed.data;

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        {
          error: `File size exceeds the 15MB limit (current: ${(file.size / (1024 * 1024)).toFixed(1)}MB)`,
        },
        { status: 400 },
      );
    }

    const uploadType = UPLOAD_TYPES.get(file.type);
    if (!uploadType) {
      return NextResponse.json(
        {
          error: `Unsupported file type: ${file.type || "unknown"}. Allowed: images, PDFs, and text documents.`,
        },
        { status: 400 },
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (!uploadType.matches(buffer)) {
      return NextResponse.json(
        { error: `File content does not match its type (${file.type}).` },
        { status: 400 },
      );
    }

    const setting = Number.parseFloat(
      (await getSystemSetting("USER_STORAGE_LIMIT_MB")) ?? "",
    );
    const limitMb = setting >= 0 ? setting : DEFAULT_STORAGE_LIMIT_MB;

    const userFolder = session.id.replace(/[^a-zA-Z0-9_-]/g, "_");
    const filename = `${crypto.randomUUID()}.${uploadType.ext}`;
    const saved = saveWithinQuota(
      path.join(process.cwd(), "public", "uploads", userFolder),
      filename,
      buffer,
      limitMb * 1024 * 1024,
    );
    if (!saved) {
      return NextResponse.json(
        {
          error: `This upload would exceed your storage limit of ${limitMb}MB.`,
        },
        { status: 413 },
      );
    }

    return NextResponse.json({
      url: `/uploads/${userFolder}/${filename}`,
      filename,
      size: file.size,
      type: file.type,
    });
  } catch (error) {
    console.error("[Upload API Error]:", error);
    return NextResponse.json(
      { error: "Failed to upload file" },
      { status: 500 },
    );
  }
}
