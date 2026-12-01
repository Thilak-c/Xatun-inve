import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import {
  addCategory,
  deleteCategory,
  readInventoryStore,
  updateCategory,
} from "@/lib/inventory-store";
import { assertSameOrigin, checkRateLimit, readJsonBody } from "@/lib/rate-limit";

export async function GET(request) {
  const rate = checkRateLimit(request, {
    keyPrefix: "admin-categories-get",
    limit: 120,
    windowMs: 60_000,
  });
  if (!rate.allowed) return rate.response;

  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: rate.headers });
  }

  try {
    const store = await readInventoryStore();
    return NextResponse.json(
      {
        lastUpdated: store.lastUpdated,
        categories: store.categories,
      },
      { headers: { ...rate.headers, "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err.message || "Failed to load categories" },
      { status: 500, headers: rate.headers }
    );
  }
}

export async function POST(request) {
  const rate = checkRateLimit(request, {
    keyPrefix: "admin-categories-write",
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
    const body = await readJsonBody(request, 32 * 1024);
    const result = await addCategory({
      name: String(body?.name || "").slice(0, 60),
      subcategories: Array.isArray(body?.subcategories) ? body.subcategories.slice(0, 100) : [],
    });
    return NextResponse.json(result, {
      status: 201,
      headers: { ...rate.headers, "Cache-Control": "no-store" },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err.message || "Failed to add category" },
      { status: err.status || 400, headers: rate.headers }
    );
  }
}

export async function PATCH(request) {
  const rate = checkRateLimit(request, {
    keyPrefix: "admin-categories-write",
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
    const body = await readJsonBody(request, 32 * 1024);
    if (!body?.slug) {
      return NextResponse.json(
        { error: "Category slug is required" },
        { status: 400, headers: rate.headers }
      );
    }
    const result = await updateCategory(body.slug, {
      name: body.name !== undefined ? String(body.name).slice(0, 60) : undefined,
      subcategories: Array.isArray(body.subcategories)
        ? body.subcategories.slice(0, 100)
        : undefined,
      brands: Array.isArray(body.brands) ? body.brands.slice(0, 100) : undefined,
    });
    if (!result) {
      return NextResponse.json(
        { error: "Category not found" },
        { status: 404, headers: rate.headers }
      );
    }
    return NextResponse.json(result, {
      headers: { ...rate.headers, "Cache-Control": "no-store" },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err.message || "Failed to update category" },
      { status: err.status || 400, headers: rate.headers }
    );
  }
}

export async function DELETE(request) {
  const rate = checkRateLimit(request, {
    keyPrefix: "admin-categories-write",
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
    const { searchParams } = new URL(request.url);
    const slug = searchParams.get("slug");
    if (!slug) {
      return NextResponse.json(
        { error: "Category slug is required" },
        { status: 400, headers: rate.headers }
      );
    }
    const deleted = await deleteCategory(slug);
    if (!deleted) {
      return NextResponse.json(
        { error: "Category not found" },
        { status: 404, headers: rate.headers }
      );
    }
    return NextResponse.json(
      { deleted: true },
      { headers: { ...rate.headers, "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err.message || "Failed to delete category" },
      { status: 400, headers: rate.headers }
    );
  }
}
