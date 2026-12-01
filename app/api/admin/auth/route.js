import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  createSessionToken,
  getSessionCookieOptions,
  isAdminAuthenticated,
  revokeAllAdminSessions,
  verifyPinInput,
} from "@/lib/admin-auth";
import {
  assertSameOrigin,
  checkRateLimit,
  readJsonBody,
  resetRateLimitForKey,
} from "@/lib/rate-limit";

export async function GET(request) {
  const rate = checkRateLimit(request, {
    keyPrefix: "admin-auth-check",
    limit: 60,
    windowMs: 60_000,
  });
  if (!rate.allowed) return rate.response;

  const authenticated = await isAdminAuthenticated();
  return NextResponse.json(
    { authenticated },
    { headers: { ...rate.headers, "Cache-Control": "no-store" } }
  );
}

export async function POST(request) {
  const rate = checkRateLimit(request, {
    keyPrefix: "admin-pin-attempt",
    limit: 10,
    windowMs: 5 * 60_000,
  });
  if (!rate.allowed) return rate.response;

  const csrfError = assertSameOrigin(request, rate.headers);
  if (csrfError) return csrfError;

  try {
    const body = await readJsonBody(request, 4096);
    const pin = body?.pin;

    if (!verifyPinInput(pin)) {
      return NextResponse.json(
        { error: "Incorrect PIN" },
        { status: 401, headers: { ...rate.headers, "Cache-Control": "no-store" } }
      );
    }

    resetRateLimitForKey(request, "admin-pin-attempt");

    const forwardedProto = (
      process.env.TRUST_PROXY === "1" || process.env.TRUST_CLOUDFLARE === "1"
        ? request.headers.get("x-forwarded-proto") || ""
        : ""
    )
      .split(",")[0]
      ?.trim()
      .toLowerCase();

    const isHttps = forwardedProto === "https" || request.url.startsWith("https://");

    const token = await createSessionToken();
    const res = NextResponse.json(
      { authenticated: true },
      { headers: { ...rate.headers, "Cache-Control": "no-store" } }
    );
    res.cookies.set({
      ...getSessionCookieOptions(isHttps),
      value: token,
    });
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err.message || "Invalid request" },
      { status: err.status || 400, headers: rate.headers }
    );
  }
}

export async function DELETE(request) {
  const csrfError = assertSameOrigin(request);
  if (csrfError) return csrfError;

  await revokeAllAdminSessions();

  const res = NextResponse.json(
    { authenticated: false },
    { headers: { "Cache-Control": "no-store" } }
  );
  res.cookies.set({
    name: ADMIN_COOKIE_NAME,
    value: "",
    path: "/",
    maxAge: 0,
  });
  return res;
}
