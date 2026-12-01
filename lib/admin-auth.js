import crypto from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { cookies } from "next/headers";

export const ADMIN_COOKIE_NAME = "xatun_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const DEFAULT_ADMIN_PINS = ["800843", "906529", "620548"];

const DATA_DIR = path.join(process.cwd(), "data");
const AUTH_STATE_FILE = path.join(DATA_DIR, "auth-state.json");

let cachedAuthState = null;

async function readAuthState() {
  if (cachedAuthState) return cachedAuthState;
  await mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await readFile(AUTH_STATE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (
      typeof parsed?.sessionVersion === "number" &&
      typeof parsed?.signingSecret === "string" &&
      parsed.signingSecret.length >= 32
    ) {
      cachedAuthState = parsed;
      return parsed;
    }
  } catch {
    // Initialize fresh state below
  }

  const fresh = {
    sessionVersion: 1,
    signingSecret: crypto.randomBytes(32).toString("hex"),
  };
  await writeAuthState(fresh);
  return fresh;
}

async function writeAuthState(nextState) {
  await mkdir(DATA_DIR, { recursive: true });
  const tmpPath = `${AUTH_STATE_FILE}.tmp.${process.pid}.${crypto.randomUUID().slice(0, 6)}`;
  await writeFile(tmpPath, JSON.stringify(nextState, null, 2), "utf8");
  await rename(tmpPath, AUTH_STATE_FILE);
  cachedAuthState = nextState;
  return nextState;
}

export function getConfiguredPins() {
  const envPins = process.env.ADMIN_PINS || process.env.ADMIN_PIN;
  if (envPins) {
    const parsed = envPins
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (parsed.length > 0) return parsed;
  }
  return DEFAULT_ADMIN_PINS;
}

async function getSigningSecretAndVersion() {
  const state = await readAuthState();
  return {
    secret: process.env.ADMIN_SECRET || state.signingSecret,
    version: state.sessionVersion,
  };
}

export function verifyPinInput(candidate) {
  const actual = Buffer.from(String(candidate ?? ""), "utf8");
  let matched = false;
  for (const pin of getConfiguredPins()) {
    const expected = Buffer.from(pin, "utf8");
    if (expected.length === actual.length && crypto.timingSafeEqual(expected, actual)) {
      matched = true;
    }
  }
  return matched;
}

export async function createSessionToken() {
  const { secret, version } = await getSigningSecretAndVersion();
  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = `${exp}.${version}`;
  const sig = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

export async function verifySessionToken(token) {
  if (!token || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;

  const [expRaw, verRaw, sig] = parts;
  const exp = Number.parseInt(expRaw, 10);
  const ver = Number.parseInt(verRaw, 10);
  if (!Number.isFinite(exp) || !Number.isFinite(ver)) return false;
  if (exp < Math.floor(Date.now() / 1000)) return false;

  const { secret, version } = await getSigningSecretAndVersion();
  if (ver !== version) return false;

  const payload = `${expRaw}.${verRaw}`;
  const expectedSig = crypto.createHmac("sha256", secret).update(payload).digest("hex");

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expectedBuf);
}

export async function revokeAllAdminSessions() {
  const state = await readAuthState();
  await writeAuthState({
    ...state,
    sessionVersion: state.sessionVersion + 1,
  });
}

export async function isAdminAuthenticated() {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export function getSessionCookieOptions(isHttps = false) {
  return {
    name: ADMIN_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
    secure: isHttps,
  };
}
