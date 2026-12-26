import "server-only";

import { del, list, put, setTtl, type ListBlobResultBlob } from "@vercel/blob";
import { storedConfigSchema, type StoredConfig } from "./types";

const CONFIG_PREFIX = "config/";
const YEAR_SECONDS = 60 * 60 * 24 * 365;

// Every save writes a new, immutable file (config/site-<timestamp>-<random>.json)
// instead of overwriting one URL, so the CDN can never serve stale settings.
function configPathname(timestamp: number): string {
  return `${CONFIG_PREFIX}site-${String(timestamp).padStart(15, "0")}.json`;
}

function configTimestamp(pathname: string): number {
  const match = /^config\/site-(\d{15})/.exec(pathname);
  return match ? Number(match[1]) : 0;
}

function pickLatest(blobs: ListBlobResultBlob[]): ListBlobResultBlob | null {
  let latest: ListBlobResultBlob | null = null;
  for (const blob of blobs) {
    if (!blob.pathname.endsWith(".json")) continue;
    if (
      !latest ||
      configTimestamp(blob.pathname) > configTimestamp(latest.pathname) ||
      (configTimestamp(blob.pathname) === configTimestamp(latest.pathname) &&
        blob.uploadedAt.getTime() > latest.uploadedAt.getTime())
    ) {
      latest = blob;
    }
  }
  return latest;
}

export async function readLatestConfig(): Promise<StoredConfig | null> {
  const { blobs } = await list({ prefix: CONFIG_PREFIX, limit: 1000 });
  const latest = pickLatest(blobs);
  if (!latest) return null;

  const response = await fetch(latest.url);
  if (!response.ok) {
    throw new Error(`Could not download the saved settings (HTTP ${response.status}).`);
  }
  return storedConfigSchema.parse(await response.json());
}

export async function writeConfig(stored: StoredConfig): Promise<void> {
  const timestamp = Date.now();
  const saved = await put(configPathname(timestamp), JSON.stringify(stored), {
    access: "public",
    addRandomSuffix: true,
    contentType: "application/json",
    cacheControlMaxAge: YEAR_SECONDS,
  });

  // Best effort cleanup. Only files older than this save are removed, so two
  // saves racing each other can never delete the newest settings.
  try {
    const { blobs } = await list({ prefix: CONFIG_PREFIX, limit: 1000 });
    const older = blobs
      .filter((blob) => blob.url !== saved.url && configTimestamp(blob.pathname) < timestamp)
      .map((blob) => blob.url);
    if (older.length > 0) await del(older);
  } catch (error) {
    console.warn("[storage] Could not clean up old settings files", error);
  }
}

function isBlobMediaUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.hostname.endsWith(".blob.vercel-storage.com") && url.pathname.startsWith("/media/");
  } catch {
    return false;
  }
}

/**
 * Media that is no longer used gets a 1-day time-to-live instead of being
 * deleted right away. Visitors who are mid-countdown on the old version of
 * the page can still load it.
 */
export async function retireMedia(urls: string[]): Promise<void> {
  const targets = urls.filter(isBlobMediaUrl);
  if (targets.length === 0) return;
  try {
    await setTtl(targets, { ttlDays: 1 });
  } catch (error) {
    console.warn("[storage] Could not schedule removal of old media", error);
  }
}
