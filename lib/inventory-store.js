import {
  copyFile,
  mkdir,
  open,
  readdir,
  readFile,
  rename,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { DEFAULT_CATEGORIES, slugify, sortSizes } from "./catalog-utils.js";

const DATA_DIR = path.join(process.cwd(), "data");
const INVENTORY_FILE = path.join(DATA_DIR, "inventory.json");
const BACKUP_FILE = path.join(DATA_DIR, "inventory.bak.json");
const LOCK_FILE = path.join(DATA_DIR, "inventory.lock");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
const TRASH_DIR = path.join(DATA_DIR, "trash");
const TRASH_UPLOADS_DIR = path.join(TRASH_DIR, "uploads");
const TRASH_LOG_FILE = path.join(TRASH_DIR, "deleted-items.json");

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB per image
const MAX_TOTAL_UPLOADS_BYTES = 1024 * 1024 * 1024; // 1 GB disk cap
const MAX_TOTAL_ITEMS = 5000;
const MAX_IMAGE_DIMENSION = 8000;
const MAX_IMAGE_PIXELS = 40_000_000;
const LOCK_STALE_MS = 15_000;

const ALLOWED_IMAGE_TYPES = new Map([
  ["image/jpeg", ".jpg"],
  ["image/jpg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
  ["image/gif", ".gif"],
  ["image/avif", ".avif"],
]);

const EXT_TO_MIME = new Map([
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".png", "image/png"],
  [".webp", "image/webp"],
  [".gif", "image/gif"],
  [".avif", "image/avif"],
]);

let writeQueue = Promise.resolve();
let cachedStore = null;
let cachedMtimeMs = 0;
let cachedSize = 0;

async function acquireFileLock(timeoutMs = 10_000) {
  await mkdir(DATA_DIR, { recursive: true });
  const deadline = Date.now() + timeoutMs;

  while (true) {
    try {
      const handle = await open(LOCK_FILE, "wx");
      await handle.writeFile(String(process.pid));
      await handle.close();
      return;
    } catch (err) {
      if (err.code !== "EEXIST") throw err;
      try {
        const info = await stat(LOCK_FILE);
        if (Date.now() - info.mtimeMs > LOCK_STALE_MS) {
          // Atomically claim stale lock so two workers don't unlink each other's new lock
          const claimed = `${LOCK_FILE}.stale.${process.pid}.${crypto.randomUUID().slice(0, 6)}`;
          await rename(LOCK_FILE, claimed).catch(() => {});
          await unlink(claimed).catch(() => {});
          continue;
        }
      } catch {
        continue;
      }
      if (Date.now() > deadline) {
        throw new Error("Inventory is busy, please try again.");
      }
      await new Promise((r) => setTimeout(r, 25));
    }
  }
}

function withLock(fn) {
  const run = async () => {
    await acquireFileLock();
    try {
      return await fn();
    } finally {
      await unlink(LOCK_FILE).catch(() => {});
    }
  };
  const next = writeQueue.then(run, run);
  writeQueue = next.catch(() => {});
  return next;
}

function createInitialStore() {
  return {
    lastUpdated: new Date().toISOString(),
    categories: DEFAULT_CATEGORIES.map((cat) => ({
      slug: cat.slug,
      name: cat.name,
      subcategories: [...cat.subcategories],
      brands: [],
    })),
    items: [],
  };
}

async function ensureDirs() {
  await mkdir(DATA_DIR, { recursive: true });
  await mkdir(UPLOADS_DIR, { recursive: true });
  await mkdir(TRASH_UPLOADS_DIR, { recursive: true });
}

function normalizeStore(parsed) {
  return {
    lastUpdated: parsed.lastUpdated || new Date().toISOString(),
    categories:
      Array.isArray(parsed.categories) && parsed.categories.length
        ? parsed.categories
        : createInitialStore().categories,
    items: Array.isArray(parsed.items) ? parsed.items : [],
  };
}

export async function readInventoryStore() {
  await ensureDirs();
  try {
    const info = await stat(INVENTORY_FILE);
    if (cachedStore && info.mtimeMs === cachedMtimeMs && info.size === cachedSize) {
      return structuredClone(cachedStore);
    }
    const raw = await readFile(INVENTORY_FILE, "utf8");
    const parsed = JSON.parse(raw);
    cachedStore = normalizeStore(parsed);
    cachedMtimeMs = info.mtimeMs;
    cachedSize = info.size;
    return structuredClone(cachedStore);
  } catch (err) {
    if (err.code === "ENOENT") {
      const initial = createInitialStore();
      await writeInventoryStore(initial);
      return structuredClone(initial);
    }
    // Attempt backup recovery if primary JSON is corrupted
    try {
      const backupRaw = await readFile(BACKUP_FILE, "utf8");
      const backupParsed = JSON.parse(backupRaw);
      const recovered = normalizeStore(backupParsed);
      await writeInventoryStore(recovered);
      return structuredClone(recovered);
    } catch {
      throw err;
    }
  }
}

async function writeInventoryStore(store) {
  await ensureDirs();
  store.lastUpdated = new Date().toISOString();

  try {
    await copyFile(INVENTORY_FILE, BACKUP_FILE);
  } catch {
    // Ignore if primary doesn't exist yet
  }

  const tmpPath = `${INVENTORY_FILE}.tmp.${process.pid}.${crypto.randomUUID().slice(0, 6)}`;
  await writeFile(tmpPath, JSON.stringify(store, null, 2), "utf8");
  await rename(tmpPath, INVENTORY_FILE);

  const info = await stat(INVENTORY_FILE);
  cachedStore = structuredClone(store);
  cachedMtimeMs = info.mtimeMs;
  cachedSize = info.size;
  return store;
}

function detectImageExtension(bytes) {
  if (!bytes || bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return ".jpg";
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return ".png";
  }
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return ".gif";
  }
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return ".webp";
  }
  if (bytes.subarray(4, 8).toString("ascii") === "ftyp") {
    const brand = bytes.subarray(8, 12).toString("ascii");
    if (brand === "avif" || brand === "avis" || brand === "mif1") {
      return ".avif";
    }
  }
  return null;
}

function parseImageDimensions(bytes, ext) {
  if (ext === ".png" && bytes.length >= 24) {
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  if (ext === ".gif" && bytes.length >= 10) {
    return { width: bytes.readUInt16LE(6), height: bytes.readUInt16LE(8) };
  }
  if (ext === ".webp" && bytes.length >= 30) {
    const chunkType = bytes.subarray(12, 16).toString("ascii");
    if (chunkType === "VP8 " && bytes.length >= 30) {
      return {
        width: bytes.readUInt16LE(26) & 0x3fff,
        height: bytes.readUInt16LE(28) & 0x3fff,
      };
    }
    if (chunkType === "VP8L" && bytes.length >= 25) {
      const b0 = bytes[21];
      const b1 = bytes[22];
      const b2 = bytes[23];
      const b3 = bytes[24];
      const width = 1 + (((b1 & 0x3f) << 8) | b0);
      const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
      return { width, height };
    }
    if (chunkType === "VP8X" && bytes.length >= 30) {
      const width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
      const height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
      return { width, height };
    }
  }
  if (ext === ".jpg") {
    let i = 2;
    while (i + 1 < bytes.length) {
      if (bytes[i] !== 0xff) break;
      while (i < bytes.length && bytes[i] === 0xff) i++;
      if (i >= bytes.length) break;

      const marker = bytes[i];
      if (marker === 0xda || marker === 0xd9) break;
      if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
        i += 1;
        continue;
      }
      if (i + 2 >= bytes.length) break;
      const len = bytes.readUInt16BE(i + 1);
      if (len < 2 || i + 1 + len > bytes.length) break;
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof && i + 7 < bytes.length) {
        return { height: bytes.readUInt16BE(i + 4), width: bytes.readUInt16BE(i + 6) };
      }
      i += 1 + len;
    }
  }
  return null;
}

/**
 * Strips EXIF/GPS/comment metadata segments from JPEG & PNG buffers.
 */
function stripImageMetadata(bytes, ext) {
  if (ext === ".jpg") {
    const out = [bytes.subarray(0, 2)];
    let i = 2;
    while (i < bytes.length) {
      if (bytes[i] !== 0xff) {
        out.push(bytes.subarray(i));
        break;
      }
      const markerStart = i;
      while (i < bytes.length && bytes[i] === 0xff) i++;
      if (i >= bytes.length) {
        out.push(bytes.subarray(markerStart));
        break;
      }
      const marker = bytes[i];
      if (marker === 0xda) {
        out.push(bytes.subarray(markerStart));
        break;
      }
      if (marker === 0xd9) {
        out.push(bytes.subarray(markerStart, i + 1));
        break;
      }
      if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
        out.push(bytes.subarray(markerStart, i + 1));
        i += 1;
        continue;
      }
      if (i + 2 >= bytes.length) {
        out.push(bytes.subarray(markerStart));
        break;
      }
      const segLen = bytes.readUInt16BE(i + 1);
      if (segLen < 2 || i + 1 + segLen > bytes.length) {
        out.push(bytes.subarray(markerStart));
        break;
      }

      // Strip APP1 (EXIF/GPS/XMP), APP13 (IPTC), and COM (0xFE)
      const shouldStrip = marker === 0xe1 || marker === 0xed || marker === 0xfe;
      if (!shouldStrip) {
        out.push(bytes.subarray(markerStart, i + 1 + segLen));
      }
      i += 1 + segLen;
    }
    return Buffer.concat(out);
  }

  if (ext === ".png" && bytes.length > 8) {
    const STRIP_CHUNKS = new Set(["tEXt", "zTXt", "iTXt", "eXIf", "tIME"]);
    const out = [bytes.subarray(0, 8)];
    let i = 8;
    while (i + 12 <= bytes.length) {
      const len = bytes.readUInt32BE(i);
      const type = bytes.subarray(i + 4, i + 8).toString("ascii");
      const total = 12 + len;
      if (i + total > bytes.length) break;
      if (!STRIP_CHUNKS.has(type)) {
        out.push(bytes.subarray(i, i + total));
      }
      i += total;
      if (type === "IEND") break;
    }
    return Buffer.concat(out);
  }

  return bytes;
}

async function getDirectoryTotalBytes(dirPath) {
  let total = 0;
  try {
    const entries = await readdir(dirPath);
    for (const name of entries) {
      try {
        const info = await stat(path.join(dirPath, name));
        total += info.size;
      } catch {
        // ignore
      }
    }
  } catch {
    // ignore
  }
  return total;
}

export async function validateImageUpload(file) {
  if (!file || typeof file.arrayBuffer !== "function") {
    throw new Error("Invalid image file");
  }

  const extFromType = ALLOWED_IMAGE_TYPES.get((file.type || "").toLowerCase());
  const originalExt = path.extname(file.name || "").toLowerCase();
  const declaredExt = extFromType || (EXT_TO_MIME.has(originalExt) ? originalExt : "");

  if (!declaredExt) {
    throw new Error("Unsupported image format. Please upload JPG, PNG, WebP, GIF, or AVIF.");
  }

  const rawBytes = Buffer.from(await file.arrayBuffer());
  if (rawBytes.length === 0) {
    throw new Error("Uploaded file is empty.");
  }
  if (rawBytes.length > MAX_IMAGE_BYTES) {
    throw new Error("Image file exceeds 8 MB limit.");
  }

  const detectedExt = detectImageExtension(rawBytes);
  if (!detectedExt) {
    throw new Error("Invalid or corrupted image file.");
  }

  const dims = parseImageDimensions(rawBytes, detectedExt);
  if (dims) {
    if (
      dims.width <= 0 ||
      dims.height <= 0 ||
      dims.width > MAX_IMAGE_DIMENSION ||
      dims.height > MAX_IMAGE_DIMENSION ||
      dims.width * dims.height > MAX_IMAGE_PIXELS
    ) {
      throw new Error("Image dimensions exceed safety limits.");
    }
  }

  const cleanBytes = stripImageMetadata(rawBytes, detectedExt);
  const baseName = slugify(path.basename(file.name || "item", originalExt)) || "item";
  const filename = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${baseName.slice(0, 32)}${detectedExt}`;

  return { filename, bytes: cleanBytes };
}

export async function saveValidatedImages(files) {
  await ensureDirs();

  // Validate ALL files before writing anything to disk
  const prepared = [];
  let incomingBytes = 0;
  for (const file of files) {
    const validated = await validateImageUpload(file);
    incomingBytes += validated.bytes.length;
    prepared.push(validated);
  }

  const currentUsedBytes = await getDirectoryTotalBytes(UPLOADS_DIR);
  if (currentUsedBytes + incomingBytes > MAX_TOTAL_UPLOADS_BYTES) {
    throw new Error("Storage quota exceeded. Please delete unused items first.");
  }

  const writtenPaths = [];
  const urls = [];
  try {
    for (const entry of prepared) {
      const target = path.join(UPLOADS_DIR, entry.filename);
      await writeFile(target, entry.bytes);
      writtenPaths.push(target);
      urls.push(`/api/uploads/${entry.filename}`);
    }
    return urls;
  } catch (err) {
    // Rollback partially written files on failure
    for (const filePath of writtenPaths) {
      await unlink(filePath).catch(() => {});
    }
    throw err;
  }
}

export async function saveUploadedImage(file) {
  const [url] = await saveValidatedImages([file]);
  return url;
}

export async function removeUploadedUrls(urls = []) {
  for (const imgUrl of urls) {
    if (!imgUrl || !imgUrl.startsWith("/api/uploads/")) continue;
    const filename = imgUrl.replace("/api/uploads/", "");
    const resolved = resolveUploadPath(filename);
    if (resolved) {
      await unlink(resolved.fullPath).catch(() => {});
    }
  }
}

export function resolveUploadPath(filename) {
  const safeName = path.basename(filename || "");
  if (!safeName || safeName !== filename) return null;
  const ext = path.extname(safeName).toLowerCase();
  const mimeType = EXT_TO_MIME.get(ext);
  if (!mimeType) return null;
  return {
    fullPath: path.join(UPLOADS_DIR, safeName),
    mimeType,
  };
}

async function archiveUnusedUpload(imgUrl, remainingItems) {
  if (!imgUrl || !imgUrl.startsWith("/api/uploads/")) return;
  const isStillReferenced = remainingItems.some((item) => item.img === imgUrl);
  if (isStillReferenced) return;
  const filename = imgUrl.replace("/api/uploads/", "");
  const resolved = resolveUploadPath(filename);
  if (!resolved) return;
  try {
    await rename(resolved.fullPath, path.join(TRASH_UPLOADS_DIR, filename));
  } catch {
    await unlink(resolved.fullPath).catch(() => {});
  }
}

async function appendTrashLog(item) {
  try {
    await ensureDirs();
    let entries = [];
    try {
      const raw = await readFile(TRASH_LOG_FILE, "utf8");
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) entries = parsed;
    } catch {
      // fresh log
    }
    entries.unshift({ ...item, deletedAt: new Date().toISOString() });
    if (entries.length > 500) entries = entries.slice(0, 500);
    const tmpPath = `${TRASH_LOG_FILE}.tmp.${process.pid}.${crypto.randomUUID().slice(0, 6)}`;
    await writeFile(tmpPath, JSON.stringify(entries, null, 2), "utf8");
    await rename(tmpPath, TRASH_LOG_FILE);
  } catch {
    // Non-fatal
  }
}

function sanitizeShortText(value, maxLen = 60) {
  return String(value ?? "").trim().slice(0, maxLen);
}

function dedupeCaseInsensitive(list, maxLen = 60, maxItems = 100) {
  const map = new Map();
  for (const raw of list || []) {
    const clean = sanitizeShortText(raw, maxLen);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!map.has(key)) {
      map.set(key, clean);
    }
  }
  return [...map.values()].slice(0, maxItems);
}

function pushUniqueCaseInsensitive(arr, value) {
  if (!value) return;
  const key = value.toLowerCase();
  if (!arr.some((existing) => existing.toLowerCase() === key)) {
    arr.push(value);
  }
}

function sanitizeSizes(list) {
  return sortSizes((list || []).map((s) => sanitizeShortText(s, 24))).slice(0, 30);
}

export function addInventoryItems(newItems) {
  return withLock(async () => {
    const store = await readInventoryStore();
    if (store.items.length + newItems.length > MAX_TOTAL_ITEMS) {
      throw new Error(`Catalog limit of ${MAX_TOTAL_ITEMS} items reached.`);
    }

    const now = new Date().toISOString();
    const prepared = newItems.map((item) => {
      const catSlug = slugify(item.category);
      const cat = store.categories.find((c) => c.slug === catSlug);
      if (!cat) {
        throw new Error(`Category "${catSlug || item.category}" does not exist.`);
      }
      return {
        id: crypto.randomUUID(),
        img: item.img,
        category: catSlug,
        subcategory: sanitizeShortText(item.subcategory, 60),
        brand: sanitizeShortText(item.brand, 60),
        sizes: sanitizeSizes(item.sizes),
        inStock: item.inStock !== false,
        createdAt: now,
        updatedAt: now,
      };
    });

    for (const entry of prepared) {
      const cat = store.categories.find((c) => c.slug === entry.category);
      if (cat) {
        pushUniqueCaseInsensitive(cat.subcategories, entry.subcategory);
        if (entry.brand) {
          if (!Array.isArray(cat.brands)) cat.brands = [];
          pushUniqueCaseInsensitive(cat.brands, entry.brand);
        }
      }
    }

    store.items = [...prepared, ...store.items];
    await writeInventoryStore(store);
    return { items: prepared, lastUpdated: store.lastUpdated };
  });
}

export function updateInventoryItem(id, updates) {
  return withLock(async () => {
    const store = await readInventoryStore();
    const index = store.items.findIndex((item) => item.id === id);
    if (index === -1) return null;

    const current = store.items[index];
    const previousImg = current.img;

    let nextCategory = current.category;
    if (updates.category !== undefined) {
      nextCategory = slugify(updates.category);
      if (!store.categories.some((c) => c.slug === nextCategory)) {
        throw new Error(`Category "${nextCategory}" does not exist.`);
      }
    }

    const updated = {
      ...current,
      ...(updates.img !== undefined ? { img: updates.img } : {}),
      category: nextCategory,
      ...(updates.subcategory !== undefined
        ? { subcategory: sanitizeShortText(updates.subcategory, 60) }
        : {}),
      ...(updates.brand !== undefined ? { brand: sanitizeShortText(updates.brand, 60) } : {}),
      ...(updates.sizes !== undefined ? { sizes: sanitizeSizes(updates.sizes) } : {}),
      ...(updates.inStock !== undefined ? { inStock: Boolean(updates.inStock) } : {}),
      updatedAt: new Date().toISOString(),
    };

    const cat = store.categories.find((c) => c.slug === updated.category);
    if (cat) {
      pushUniqueCaseInsensitive(cat.subcategories, updated.subcategory);
      if (updated.brand) {
        if (!Array.isArray(cat.brands)) cat.brands = [];
        pushUniqueCaseInsensitive(cat.brands, updated.brand);
      }
    }

    store.items[index] = updated;
    await writeInventoryStore(store);

    if (previousImg !== updated.img) {
      await archiveUnusedUpload(previousImg, store.items);
    }

    return { item: updated, lastUpdated: store.lastUpdated };
  });
}

export function deleteInventoryItem(id) {
  return withLock(async () => {
    const store = await readInventoryStore();
    const target = store.items.find((item) => item.id === id);
    if (!target) return null;

    store.items = store.items.filter((item) => item.id !== id);
    await writeInventoryStore(store);
    await archiveUnusedUpload(target.img, store.items);
    await appendTrashLog(target);
    return { deleted: true, lastUpdated: store.lastUpdated };
  });
}

export function addCategory({ name, subcategories = [], brands = [] }) {
  return withLock(async () => {
    const store = await readInventoryStore();
    const cleanName = sanitizeShortText(name, 60);
    const slug = slugify(cleanName);
    if (!cleanName || !slug) {
      throw new Error("Category name is required.");
    }
    if (store.categories.some((c) => c.slug === slug)) {
      throw new Error("Category already exists.");
    }
    if (store.categories.length >= 100) {
      throw new Error("Maximum category limit reached.");
    }
    const cleanSubs = dedupeCaseInsensitive(subcategories, 60, 100);
    const cleanBrands = dedupeCaseInsensitive(brands, 60, 100);
    const category = { slug, name: cleanName, subcategories: cleanSubs, brands: cleanBrands };
    store.categories.push(category);
    await writeInventoryStore(store);
    return { category, categories: store.categories };
  });
}

export function updateCategory(slug, { name, subcategories, brands }) {
  return withLock(async () => {
    const store = await readInventoryStore();
    const cat = store.categories.find((c) => c.slug === slug);
    if (!cat) return null;

    if (name !== undefined && sanitizeShortText(name, 60)) {
      cat.name = sanitizeShortText(name, 60);
    }
    if (Array.isArray(subcategories)) {
      cat.subcategories = dedupeCaseInsensitive(subcategories, 60, 100);
    }
    if (Array.isArray(brands)) {
      cat.brands = dedupeCaseInsensitive(brands, 60, 100);
    }

    await writeInventoryStore(store);
    return { category: cat, categories: store.categories };
  });
}

export function deleteCategory(slug) {
  return withLock(async () => {
    const store = await readInventoryStore();
    const hasItems = store.items.some((item) => item.category === slug);
    if (hasItems) {
      throw new Error("Cannot delete a category that still has inventory items.");
    }
    const before = store.categories.length;
    store.categories = store.categories.filter((c) => c.slug !== slug);
    if (store.categories.length === before) return false;
    await writeInventoryStore(store);
    return true;
  });
}
