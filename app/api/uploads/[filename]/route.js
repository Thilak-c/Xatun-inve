import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { resolveUploadPath } from "@/lib/inventory-store";
import { buildEtag, checkRateLimit } from "@/lib/rate-limit";

export async function GET(request, context) {
  const rate = checkRateLimit(request, {
    keyPrefix: "pub-uploads",
    limit: 300,
    windowMs: 60_000,
  });
  if (!rate.allowed) return rate.response;

  const { filename } = await context.params;
  const resolved = resolveUploadPath(filename);

  if (!resolved) {
    return NextResponse.json({ error: "Not found" }, { status: 404, headers: rate.headers });
  }

  try {
    const info = await stat(resolved.fullPath);
    if (!info.isFile()) {
      return NextResponse.json({ error: "Not found" }, { status: 404, headers: rate.headers });
    }

    const etag = buildEtag(`img:${filename}:${info.size}:${info.mtimeMs}`);
    const headers = {
      ...rate.headers,
      "Content-Type": resolved.mimeType,
      "Content-Length": String(info.size),
      ETag: etag,
      "Cache-Control": "public, max-age=31536000, immutable",
    };

    if (request.headers.get("if-none-match") === etag) {
      return new NextResponse(null, { status: 304, headers });
    }

    const stream = Readable.toWeb(createReadStream(resolved.fullPath));
    return new NextResponse(stream, { status: 200, headers });
  } catch (err) {
    if (err.code === "ENOENT") {
      return NextResponse.json({ error: "Not found" }, { status: 404, headers: rate.headers });
    }
    return NextResponse.json(
      { error: "Failed to read image" },
      { status: 500, headers: rate.headers }
    );
  }
}
