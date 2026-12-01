import { NextResponse } from "next/server";
import { readInventoryStore } from "@/lib/inventory-store";
import { buildEtag, checkRateLimit } from "@/lib/rate-limit";

export async function GET(request) {
  const rate = checkRateLimit(request, {
    keyPrefix: "pub-inventory",
    limit: 120,
    windowMs: 60_000,
  });
  if (!rate.allowed) return rate.response;

  try {
    const { searchParams } = new URL(request.url);
    const category = (searchParams.get("c") || "").trim().slice(0, 80);
    const offsetRaw = Number.parseInt(searchParams.get("offset") || "0", 10);
    const limitRaw = Number.parseInt(searchParams.get("limit") || "0", 10);
    const offset = Number.isFinite(offsetRaw) && offsetRaw > 0 ? offsetRaw : 0;
    const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 500) : 0;

    const store = await readInventoryStore();
    const etag = buildEtag(`inv:${store.lastUpdated}:${category || "all"}:${offset}:${limit}`);
    const cacheHeaders = {
      ...rate.headers,
      ETag: etag,
      "Cache-Control": "public, max-age=0, must-revalidate",
    };

    if (request.headers.get("if-none-match") === etag) {
      return new NextResponse(null, { status: 304, headers: cacheHeaders });
    }

    let items = store.items.filter((item) => item.inStock !== false);
    if (category) {
      items = items.filter((item) => item.category === category);
    }
    if (offset > 0 || limit > 0) {
      items = items.slice(offset, limit > 0 ? offset + limit : undefined);
    }

    return NextResponse.json(
      {
        lastUpdated: store.lastUpdated,
        categories: store.categories,
        items,
      },
      { headers: cacheHeaders }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err.message || "Failed to load inventory" },
      { status: 500, headers: rate.headers }
    );
  }
}
