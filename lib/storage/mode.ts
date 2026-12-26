import "server-only";

import type { StorageMode } from "./types";

export type { StorageMode } from "./types";

/**
 * Netlify sets NETLIFY=true during builds, and URL, SITE_ID and SITE_NAME in
 * functions at runtime. Netlify Blobs credentials are injected per request.
 */
function isNetlify(): boolean {
  const env = process.env;
  return (
    env.NETLIFY === "true" ||
    Boolean(env.NETLIFY_BLOBS_CONTEXT) ||
    Boolean((globalThis as { netlifyBlobsContext?: unknown }).netlifyBlobsContext) ||
    Boolean(env.SITE_ID && env.SITE_NAME && env.URL)
  );
}

export function getStorageMode(): StorageMode {
  const forced = process.env.STORAGE_DRIVER;
  if (forced === "local" || forced === "netlify" || forced === "blob") return forced;
  if (process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN) return "blob";
  if (isNetlify()) return "netlify";
  if (process.env.NODE_ENV === "development") return "local";
  return "none";
}
