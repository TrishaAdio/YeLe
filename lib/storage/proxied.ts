import "server-only";

import { z } from "zod";
import {
  CHUNK_BYTES,
  PROXIED_MEDIA_PREFIX,
  maxUploadBytes,
  parseProxiedMediaName,
  proxiedMediaName,
  proxiedMediaUrl,
  type MediaKind,
} from "@/lib/media";
import type { KeyValueStore } from "./kv";
import { localStore } from "./local";
import { netlifyStore } from "./netlify";
import { getStorageMode } from "./mode";
import { storedConfigSchema, type StoredConfig } from "./types";

/**
 * Storage where our own routes receive uploads and serve media back:
 * Netlify Blobs on Netlify, ./.data locally.
 *
 * Layout:
 *   config/site.json           saved settings
 *   media/<name>/started       upload start time (for cleanup)
 *   media/<name>/part-<n>      file content, CHUNK_BYTES per part
 *   media/<name>/manifest      written last; the file exists once it's there
 */
export function getProxiedStore(): KeyValueStore | null {
  const mode = getStorageMode();
  if (mode === "netlify") return netlifyStore;
  if (mode === "local") return localStore;
  return null;
}

const CONFIG_KEY = "config/site.json";
const MEDIA_ROOT = "media/";
const decoder = new TextDecoder();

const mediaKey = (name: string, file: string) => `${MEDIA_ROOT}${name}/${file}`;

export async function readStoredConfig(store: KeyValueStore): Promise<StoredConfig | null> {
  const raw = await store.get(CONFIG_KEY, { fresh: true });
  return raw ? storedConfigSchema.parse(JSON.parse(decoder.decode(raw))) : null;
}

export async function writeStoredConfig(store: KeyValueStore, stored: StoredConfig): Promise<void> {
  await store.set(CONFIG_KEY, JSON.stringify(stored));
}

// ---------------------------------------------------------------- uploads

const manifestSchema = z.object({
  version: z.literal(1),
  contentType: z.string(),
  size: z.number().int().positive(),
  chunkSize: z.number().int().positive(),
  parts: z.number().int().positive(),
  createdAt: z.string(),
});
type MediaManifest = z.infer<typeof manifestSchema>;

export type ChunkInput = {
  kind: MediaKind;
  id: string;
  contentType: string;
  index: number;
  total: number;
  size: number;
  data: Uint8Array;
};

export class UploadError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Stores one chunk. Returns the media URL once the last chunk is in. */
export async function saveChunk(store: KeyValueStore, input: ChunkInput): Promise<string | null> {
  const { kind, id, contentType, index, total, size, data } = input;
  const maxBytes = maxUploadBytes(kind, "proxied");
  if (size < 1 || size > maxBytes) throw new UploadError("File is too large.", 413);
  if (total !== Math.ceil(size / CHUNK_BYTES)) throw new UploadError("Invalid chunk count.", 400);
  if (index < 0 || index >= total) throw new UploadError("Invalid chunk index.", 400);
  const expected = index < total - 1 ? CHUNK_BYTES : size - CHUNK_BYTES * (total - 1);
  if (data.byteLength !== expected) throw new UploadError("Chunk has the wrong size.", 400);

  const name = proxiedMediaName(kind, id, contentType);
  if (await store.has(mediaKey(name, "manifest"))) {
    // A retried last chunk whose first response got lost: the file is done.
    if (index === total - 1) return proxiedMediaUrl(name);
    throw new UploadError("This upload is already complete.", 409);
  }
  if (index === 0) await store.set(mediaKey(name, "started"), new Date().toISOString());
  await store.set(mediaKey(name, `part-${index}`), data);
  if (index < total - 1) return null;

  for (let part = 0; part < total - 1; part += 1) {
    if (!(await store.has(mediaKey(name, `part-${part}`)))) {
      throw new UploadError("Some parts of the file are missing. Please upload it again.", 409);
    }
  }
  const manifest: MediaManifest = {
    version: 1,
    contentType,
    size,
    chunkSize: CHUNK_BYTES,
    parts: total,
    createdAt: new Date().toISOString(),
  };
  await store.set(mediaKey(name, "manifest"), JSON.stringify(manifest));
  return proxiedMediaUrl(name);
}

// ---------------------------------------------------------------- serving

async function readManifest(store: KeyValueStore, name: string): Promise<MediaManifest | null> {
  const raw = await store.get(mediaKey(name, "manifest"));
  if (!raw) return null;
  const parsed = manifestSchema.safeParse(JSON.parse(decoder.decode(raw)));
  return parsed.success ? parsed.data : null;
}

type ByteRange = { start: number; end: number };

/** Parses a single `bytes=` range. null = no usable Range header, "invalid" = unsatisfiable. */
function parseRange(header: string | null, size: number): ByteRange | null | "invalid" {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  // Multiple ranges or other units: ignore the header and send everything.
  if (!match || (!match[1] && !match[2])) return null;
  if (!match[1]) {
    const suffix = Number(match[2]);
    if (suffix === 0) return "invalid";
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }
  const start = Number(match[1]);
  const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (start >= size || start > end) return "invalid";
  return { start, end };
}

function streamRange(store: KeyValueStore, name: string, manifest: MediaManifest, range: ByteRange) {
  let part = Math.floor(range.start / manifest.chunkSize);
  const lastPart = Math.floor(range.end / manifest.chunkSize);
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (part > lastPart) {
        controller.close();
        return;
      }
      const bytes = await store.get(mediaKey(name, `part-${part}`));
      if (!bytes) {
        controller.error(new Error(`Missing part ${part} of ${name}`));
        return;
      }
      const partStart = part * manifest.chunkSize;
      const from = Math.max(0, range.start - partStart);
      const to = Math.min(bytes.byteLength, range.end - partStart + 1);
      controller.enqueue(bytes.subarray(from, to));
      part += 1;
    },
  });
}

/** Serves a proxied file with Range support (iPhones need it for audio). */
export async function serveMedia(store: KeyValueStore, name: string, request: Request): Promise<Response> {
  const notFound = () => new Response("Not found", { status: 404 });
  if (!parseProxiedMediaName(name)) return notFound();
  const manifest = await readManifest(store, name);
  if (!manifest) return notFound();

  // Names contain a random id and never change, so the name works as an ETag.
  const etag = `"${name}"`;
  const headers: Record<string, string> = {
    "content-type": manifest.contentType,
    "accept-ranges": "bytes",
    etag,
    "x-content-type-options": "nosniff",
  };
  if (request.headers.get("if-none-match") === etag) {
    return new Response(null, { status: 304, headers: { ...headers, "cache-control": "public, max-age=31536000, immutable" } });
  }

  const range = parseRange(request.headers.get("range"), manifest.size);
  if (range === "invalid") {
    return new Response(null, { status: 416, headers: { "content-range": `bytes */${manifest.size}` } });
  }
  const selected = range ?? { start: 0, end: manifest.size - 1 };
  const body = streamRange(store, name, manifest, selected);
  headers["content-length"] = String(selected.end - selected.start + 1);

  if (!range) {
    // Full responses may be cached by the CDN; partial ones only by the browser.
    headers["cache-control"] = "public, max-age=31536000, immutable";
    return new Response(body, { status: 200, headers });
  }
  headers["cache-control"] = "private, max-age=31536000, immutable";
  headers["content-range"] = `bytes ${selected.start}-${selected.end}/${manifest.size}`;
  return new Response(body, { status: 206, headers });
}

// ---------------------------------------------------------------- cleanup

const DAY_MS = 24 * 60 * 60 * 1000;

function nameFromUrl(url: string | null): string | null {
  if (!url?.startsWith(PROXIED_MEDIA_PREFIX)) return null;
  return url.slice(PROXIED_MEDIA_PREFIX.length);
}

/**
 * Deletes media that neither the new nor the previous settings use and that
 * was uploaded more than a day ago. Keeping the previous files means visitors
 * who are mid-countdown on the old version of the page can still load them.
 */
export async function removeUnusedMedia(store: KeyValueStore, keepUrls: (string | null)[], now: number) {
  const keep = new Set(keepUrls.map(nameFromUrl).filter(Boolean));
  const names = new Set(
    (await store.list(MEDIA_ROOT)).map((key) => key.slice(MEDIA_ROOT.length).split("/")[0]).filter(Boolean),
  );
  for (const name of names) {
    if (keep.has(name) || !parseProxiedMediaName(name)) continue;
    const started = await store.get(mediaKey(name, "started"));
    const startedAt = started ? Date.parse(decoder.decode(started)) : 0;
    if (Number.isFinite(startedAt) && now - startedAt < DAY_MS) continue;
    await store.deletePrefix(`${MEDIA_ROOT}${name}/`);
  }
}

