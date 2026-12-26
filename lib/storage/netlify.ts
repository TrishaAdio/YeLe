import "server-only";

import { getStore } from "@netlify/blobs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { KeyValueStore } from "./kv";

// Keep in sync with netlify/plugins/config-snapshot/index.js.
export const NETLIFY_STORE_NAME = "surprise-countdown";
const SNAPSHOT_FILE = ".netlify-site-config.json";

// Next.js wraps fetch to dedupe GET requests and keeps a copy of each
// response body. The Blobs client cancels the body of a 404, and that cancel
// waits for the copy, so reading a missing key would never return. A request
// with its own signal skips the dedupe wrapper.
const blobsFetch: typeof fetch = (input, init) =>
  fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(30_000) });

// Netlify injects Blobs credentials into functions, so the store is opened
// per call instead of once at module load.
function store() {
  return getStore({ name: NETLIFY_STORE_NAME, fetch: blobsFetch });
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

export const netlifyStore: KeyValueStore = {
  async get(key, options) {
    const data: ArrayBuffer | null = await store().get(key, {
      type: "arrayBuffer",
      consistency: options?.fresh ? "strong" : "eventual",
    });
    return data ? new Uint8Array(data) : null;
  },

  async set(key, value) {
    await store().set(key, typeof value === "string" ? value : toArrayBuffer(value));
  },

  async has(key) {
    return (await store().getMetadata(key)) !== null;
  },

  async list(prefix) {
    const { blobs } = await store().list({ prefix });
    return blobs.map((blob) => blob.key);
  },

  async deletePrefix(prefix) {
    const blobs = store();
    const { blobs: entries } = await blobs.list({ prefix });
    await Promise.all(entries.map((entry) => blobs.delete(entry.key)));
  },
};

export function isMissingBlobsEnvironment(error: unknown): boolean {
  return error instanceof Error && error.name === "MissingBlobsEnvironmentError";
}

/**
 * Netlify Blobs isn't reachable from the build command, only from build
 * plugins and functions. The config-snapshot build plugin copies the saved
 * settings into this file before `next build`, so the prerendered page is
 * built with them.
 *
 * Returns undefined when there's no snapshot (the plugin didn't run).
 */
export async function readBuildSnapshot(): Promise<unknown> {
  try {
    const file = path.join(/* turbopackIgnore: true */ process.cwd(), SNAPSHOT_FILE);
    return JSON.parse(await readFile(file, "utf8")) as unknown;
  } catch {
    return undefined;
  }
}
