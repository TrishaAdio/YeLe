import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { DEFAULT_CONFIG, SITE_CONFIG_TAG, normalizeConfig, type SiteConfig } from "@/lib/config";
import * as blobStore from "@/lib/storage/blob";
import * as localStore from "@/lib/storage/local";
import { getStorageMode } from "@/lib/storage/mode";
import type { StoredConfig } from "@/lib/storage/types";

async function readStored(): Promise<StoredConfig | null> {
  switch (getStorageMode()) {
    case "blob":
      return blobStore.readLatestConfig();
    case "local":
      return localStore.readConfig();
    default:
      return null;
  }
}

/**
 * Config for the public page. Cached until the admin saves (the save action
 * calls updateTag), so visitors get a prerendered page and storage is only
 * read at build time and right after a change.
 */
export async function getSiteConfig(): Promise<SiteConfig> {
  "use cache";
  cacheTag(SITE_CONFIG_TAG);
  try {
    const stored = await readStored();
    cacheLife("max");
    return stored ? normalizeConfig(stored.config) : DEFAULT_CONFIG;
  } catch (error) {
    // Storage hiccup: serve defaults for now and retry within a few minutes
    // instead of pinning the fallback until the next save.
    console.error("[site-config] Could not read saved settings, using defaults for now.", error);
    cacheLife("minutes");
    return DEFAULT_CONFIG;
  }
}

/** Uncached read for the admin panel, so it always shows what's stored. */
export async function readSiteConfigFresh(): Promise<{ config: SiteConfig; updatedAt: string | null }> {
  const stored = await readStored();
  return stored
    ? { config: normalizeConfig(stored.config), updatedAt: stored.updatedAt }
    : { config: DEFAULT_CONFIG, updatedAt: null };
}

export async function persistSiteConfig(next: SiteConfig, previous: SiteConfig): Promise<string> {
  const mode = getStorageMode();
  const stored: StoredConfig = { version: 1, updatedAt: new Date().toISOString(), config: next };

  if (mode === "blob") await blobStore.writeConfig(stored);
  else if (mode === "local") await localStore.writeConfig(stored);
  else throw new Error("Storage is not connected.");

  const inUse = new Set([next.revealImageUrl, next.revealAudioUrl]);
  const replaced = [previous.revealImageUrl, previous.revealAudioUrl].filter(
    (url): url is string => typeof url === "string" && !inUse.has(url),
  );
  if (replaced.length > 0) {
    if (mode === "blob") await blobStore.retireMedia(replaced);
    else await localStore.retireMedia(replaced);
  }
  return stored.updatedAt;
}
