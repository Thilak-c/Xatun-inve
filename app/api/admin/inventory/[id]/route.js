import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import {
  deleteInventoryItem,
  removeUploadedUrls,
  saveUploadedImage,
  updateInventoryItem,
} from "@/lib/inventory-store";
import { assertSameOrigin, checkRateLimit, readJsonBody } from "@/lib/rate-limit";

const MAX_EDIT_MULTIPART_BYTES = 10 * 1024 * 1024;

function parseSizesInput(raw) {
  if (raw === null || raw === undefined) return undefined;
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

export async function PATCH(request, context) {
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

  let newUploadedImg = "";
  try {
    const { id } = await context.params;
    const contentType = request.headers.get("content-type") || "";
    const updates = {};

    if (contentType.includes("multipart/form-data")) {
      const contentLength = Number.parseInt(request.headers.get("content-length") || "", 10);
      if (Number.isFinite(contentLength) && contentLength > MAX_EDIT_MULTIPART_BYTES) {
        return NextResponse.json(
          { error: "Upload payload exceeds 10 MB limit." },
          { status: 413, headers: rate.headers }
        );
      }
      const formData = await request.formData();
      const photo = formData.get("photo");
      if (photo && typeof photo === "object" && photo.size > 0) {
        newUploadedImg = await saveUploadedImage(photo);
        updates.img = newUploadedImg;
      }
      if (formData.has("category")) {
        updates.category = String(formData.get("category") || "").slice(0, 80);
      }
      if (formData.has("subcategory")) {
        updates.subcategory = String(formData.get("subcategory") || "").slice(0, 60);
      }
      if (formData.has("brand")) {
        updates.brand = String(formData.get("brand") || "").slice(0, 60);
      }
      if (formData.has("sizes")) {
        updates.sizes = parseSizesInput(formData.get("sizes"))?.slice(0, 30);
      }
      if (formData.has("inStock")) {
        updates.inStock = String(formData.get("inStock")) !== "false";
      }
    } else {
      const body = await readJsonBody(request, 32 * 1024);
      if (body.category !== undefined) updates.category = String(body.category).slice(0, 80);
      if (body.subcategory !== undefined) {
        updates.subcategory = String(body.subcategory).slice(0, 60);
      }
      if (body.brand !== undefined) updates.brand = String(body.brand).slice(0, 60);
      if (body.sizes !== undefined) updates.sizes = parseSizesInput(body.sizes)?.slice(0, 30);
      if (body.inStock !== undefined) updates.inStock = Boolean(body.inStock);
    }

    const result = await updateInventoryItem(id, updates);
    if (!result) {
      if (newUploadedImg) await removeUploadedUrls([newUploadedImg]);
      return NextResponse.json(
        { error: "Item not found" },
        { status: 404, headers: rate.headers }
      );
    }

    return NextResponse.json(result, {
      headers: { ...rate.headers, "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (newUploadedImg) await removeUploadedUrls([newUploadedImg]);
    return NextResponse.json(
      { error: err.message || "Failed to update item" },
      { status: err.status || 400, headers: rate.headers }
    );
  }
}

export async function DELETE(request, context) {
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

  try {
    const { id } = await context.params;
    const result = await deleteInventoryItem(id);
    if (!result) {
      return NextResponse.json(
        { error: "Item not found" },
        { status: 404, headers: rate.headers }
      );
    }
    return NextResponse.json(result, {
      headers: { ...rate.headers, "Cache-Control": "no-store" },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err.message || "Failed to delete item" },
      { status: 500, headers: rate.headers }
    );
  }
}
