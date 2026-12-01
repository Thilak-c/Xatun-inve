import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import {
  addInventoryItems,
  readInventoryStore,
  removeUploadedUrls,
  saveValidatedImages,
} from "@/lib/inventory-store";
import { assertSameOrigin, checkRateLimit } from "@/lib/rate-limit";

const MAX_UPLOAD_FILES = 15;
const MAX_MULTIPART_BYTES = 125 * 1024 * 1024;

function parseSizesInput(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  const str = String(raw).trim();
  if (!str) return [];
  try {
    const parsed = JSON.parse(str);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // Fallback to comma-separated string
  }
  return str.split(",").map((s) => s.trim()).filter(Boolean);
}

export async function GET(request) {
  const rate = checkRateLimit(request, {
    keyPrefix: "admin-inventory-get",
    limit: 120,
    windowMs: 60_000,
  });
  if (!rate.allowed) return rate.response;

  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: rate.headers });
  }

  try {
    const { searchParams } = new URL(request.url);
    const category = (searchParams.get("c") || "").trim().slice(0, 80);

    const store = await readInventoryStore();
    const items = category
      ? store.items.filter((item) => item.category === category)
      : store.items;

    return NextResponse.json(
      {
        lastUpdated: store.lastUpdated,
        categories: store.categories,
        items,
      },
      { headers: { ...rate.headers, "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err.message || "Failed to load inventory" },
      { status: 500, headers: rate.headers }
    );
  }
}

export async function POST(request) {
  const rate = checkRateLimit(request, {
    keyPrefix: "admin-inventory-write",
    limit: 60,
    windowMs: 60_000,
  });
  if (!rate.allowed) return rate.response;

  const csrfError = assertSameOrigin(request, rate.headers);
  if (csrfError) return csrfError;

  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: rate.headers });
  }

  const contentLength = Number.parseInt(request.headers.get("content-length") || "", 10);
  if (Number.isFinite(contentLength) && contentLength > MAX_MULTIPART_BYTES) {
    return NextResponse.json(
      { error: "Upload payload exceeds 125 MB limit." },
      { status: 413, headers: rate.headers }
    );
  }

  let uploadedUrls = [];
  try {
    const contentType = request.headers.get("content-type") || "";
    if (!contentType.includes("multipart/form-data")) {
      return NextResponse.json(
        { error: "Multipart form upload required" },
        { status: 400, headers: rate.headers }
      );
    }

    const formData = await request.formData();
    const category = String(formData.get("category") || "").slice(0, 80);
    const subcategory = String(formData.get("subcategory") || "").slice(0, 60);
    const brand = String(formData.get("brand") || "").slice(0, 60);
    const sizes = parseSizesInput(formData.get("sizes")).slice(0, 30);
    const inStockRaw = formData.get("inStock");
    const inStock = inStockRaw === null ? true : String(inStockRaw) !== "false";

    if (!category) {
      return NextResponse.json(
        { error: "Category is required" },
        { status: 400, headers: rate.headers }
      );
    }

    const files = formData
      .getAll("photos")
      .filter((entry) => entry && typeof entry === "object" && entry.size > 0);

    if (files.length === 0) {
      return NextResponse.json(
        { error: "Please select at least one photo to upload" },
        { status: 400, headers: rate.headers }
      );
    }
    if (files.length > MAX_UPLOAD_FILES) {
      return NextResponse.json(
        { error: `Maximum ${MAX_UPLOAD_FILES} photos per upload.` },
        { status: 400, headers: rate.headers }
      );
    }

    uploadedUrls = await saveValidatedImages(files);

    const result = await addInventoryItems(
      uploadedUrls.map((img) => ({
        img,
        category,
        subcategory,
        brand,
        sizes,
        inStock,
      }))
    );

    return NextResponse.json(result, {
      status: 201,
      headers: { ...rate.headers, "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (uploadedUrls.length > 0) {
      await removeUploadedUrls(uploadedUrls);
    }
    return NextResponse.json(
      { error: err.message || "Failed to add inventory item" },
      { status: 400, headers: rate.headers }
    );
  }
}
