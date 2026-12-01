import { NextResponse } from "next/server";

const buckets = new Map();
const MAX_BUCKETS = 10_000;

function evictOldestIfFull(now) {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [key, entry] of buckets) {
    if (entry.resetAt <= now || buckets.size >= MAX_BUCKETS) {
      buckets.delete(key);
    }
    if (buckets.size < MAX_BUCKETS) break;
  }
}

export function getClientIp(request) {
  if (process.env.TRUST_CLOUDFLARE === "1") {
    const cfIp = request.headers.get("cf-connecting-ip")?.trim();
    if (cfIp) return cfIp;
  }
  if (process.env.TRUST_PROXY === "1") {
    const forwarded = request.headers.get("x-forwarded-for");
    if (forwarded) {
      const first = forwarded.split(",")[0]?.trim();
      if (first) return first;
    }
    const realIp = request.headers.get("x-real-ip")?.trim();
    if (realIp) return realIp;
  }
  return "direct";
}

/**
 * Per-IP bounded LRU fixed-window rate limiter.
 */
export function checkRateLimit(request, { keyPrefix, limit, windowMs }) {
  const now = Date.now();
  const ip = getClientIp(request);
  const key = `${keyPrefix}:${ip}`;
  let entry = buckets.get(key);

  if (entry) {
    buckets.delete(key);
  }

  if (!entry || entry.resetAt <= now) {
    evictOldestIfFull(now);
    entry = { count: 0, resetAt: now + windowMs };
  }

  entry.count += 1;
  buckets.set(key, entry);

  const remaining = Math.max(0, limit - entry.count);
  const resetSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));

  const headers = {
    "X-RateLimit-Limit": String(limit),
    "X-RateLimit-Remaining": String(remaining),
    "X-RateLimit-Reset": String(Math.ceil(entry.resetAt / 1000)),
    "X-Content-Type-Options": "nosniff",
  };

  if (entry.count > limit) {
    return {
      allowed: false,
      headers,
      response: NextResponse.json(
        { error: "Too many requests. Please slow down and try again." },
        {
          status: 429,
          headers: {
            ...headers,
            "Retry-After": String(resetSeconds),
          },
        }
      ),
    };
  }

  return { allowed: true, headers, response: null };
}

export function resetRateLimitForKey(request, keyPrefix) {
  const ip = getClientIp(request);
  buckets.delete(`${keyPrefix}:${ip}`);
}

export function buildEtag(seed) {
  return `"${Buffer.from(String(seed)).toString("base64url")}"`;
}

/**
 * Verifies same-origin for browser state-changing requests (CSRF defense).
 */
export function assertSameOrigin(request, extraHeaders = {}) {
  const host =
    (process.env.TRUST_PROXY === "1"
      ? request.headers.get("x-forwarded-host")
      : null) || request.headers.get("host");

  if (!host) return null;

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host) {
        return NextResponse.json(
          { error: "Forbidden cross-origin request" },
          { status: 403, headers: extraHeaders }
        );
      }
      return null;
    } catch {
      return NextResponse.json(
        { error: "Invalid Origin header" },
        { status: 403, headers: extraHeaders }
      );
    }
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      const refererHost = new URL(referer).host;
      if (refererHost !== host) {
        return NextResponse.json(
          { error: "Forbidden cross-origin referer" },
          { status: 403, headers: extraHeaders }
        );
      }
    } catch {
      return NextResponse.json(
        { error: "Invalid Referer header" },
        { status: 403, headers: extraHeaders }
      );
    }
  }

  return null;
}

/**
 * Safely reads and parses JSON up to `maxBytes`.
 */
export async function readJsonBody(request, maxBytes = 32 * 1024) {
  const contentLength = Number.parseInt(request.headers.get("content-length") || "", 10);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    const err = new Error("Request body too large.");
    err.status = 413;
    throw err;
  }

  const raw = await request.text();
  if (Buffer.byteLength(raw, "utf8") > maxBytes) {
    const err = new Error("Request body too large.");
    err.status = 413;
    throw err;
  }

  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error("Invalid JSON payload.");
    err.status = 400;
    throw err;
  }
}
