import { NextResponse } from "next/server";
import { readInventoryStore } from "@/lib/inventory-store";
import { buildEtag, checkRateLimit } from "@/lib/rate-limit";

export async function GET(request) {
  const rate = checkRateLimit(request, {
    keyPrefix: "pub-categories",
    limit: 120,
    windowMs: 60_000,
  });
  if (!rate.allowed) return rate.response;

  try {
    const store = await readInventoryStore();
    const etag = buildEtag(`cats:${store.lastUpdated}`);
    const cacheHeaders = {
      ...rate.headers,
      ETag: etag,
      "Cache-Control": "public, max-age=0, must-revalidate",
    };

    if (request.headers.get("if-none-match") === etag) {
      return new NextResponse(null, { status: 304, headers: cacheHeaders });
    }

    return NextResponse.json(
      {
        lastUpdated: store.lastUpdated,
        categories: store.categories,
      },
      { headers: cacheHeaders }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err.message || "Failed to load categories" },
      { status: 500, headers: rate.headers }
    );
  }
}
