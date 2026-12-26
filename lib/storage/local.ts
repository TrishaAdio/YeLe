import "server-only";

import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { MEDIA_RULES, type MediaKind } from "@/lib/media";
import { storedConfigSchema, type StoredConfig } from "./types";

// Local storage keeps everything in ./.data (gitignored). It's meant for
// `npm run dev` and self-hosting; Vercel's filesystem is read-only.
const DATA_DIR = path.join(/* turbopackIgnore: true */ process.cwd(), ".data");
const CONFIG_FILE = path.join(DATA_DIR, "site-config.json");
const MEDIA_DIR = path.join(DATA_DIR, "media");

export const LOCAL_MEDIA_ROUTE = "/api/local-media/";
const MEDIA_NAME = /^(photo|sound)-[0-9a-f-]{36}\.([a-z0-9]{2,5})$/;

function isNotFound(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}

export async function readConfig(): Promise<StoredConfig | null> {
  try {
    const raw = await readFile(CONFIG_FILE, "utf8");
    return storedConfigSchema.parse(JSON.parse(raw));
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

export async function writeConfig(stored: StoredConfig): Promise<void> {
  await mkdir(DATA_DIR, { recursive: true });
  const temp = `${CONFIG_FILE}.${randomUUID()}.tmp`;
  await writeFile(temp, JSON.stringify(stored, null, 2));
  await rename(temp, CONFIG_FILE);
}

export async function saveMedia(kind: MediaKind, contentType: string, data: ArrayBuffer): Promise<string> {
  const rule = MEDIA_RULES[kind];
  const name = `${rule.baseName}-${randomUUID()}.${rule.types[contentType]}`;
  await mkdir(MEDIA_DIR, { recursive: true });
  await writeFile(path.join(MEDIA_DIR, name), Buffer.from(data));
  return `${LOCAL_MEDIA_ROUTE}${name}`;
}

export async function readMedia(name: string): Promise<{ data: Buffer; contentType: string } | null> {
  const match = MEDIA_NAME.exec(name);
  if (!match) return null;
  const kind: MediaKind = match[1] === "photo" ? "image" : "audio";
  const contentType = Object.entries(MEDIA_RULES[kind].types).find(([, ext]) => ext === match[2])?.[0];
  if (!contentType) return null;
  try {
    return { data: await readFile(path.join(MEDIA_DIR, name)), contentType };
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

export async function retireMedia(urls: string[]): Promise<void> {
  for (const url of urls) {
    if (!url.startsWith(LOCAL_MEDIA_ROUTE)) continue;
    const name = url.slice(LOCAL_MEDIA_ROUTE.length);
    if (!MEDIA_NAME.test(name)) continue;
    await unlink(path.join(MEDIA_DIR, name)).catch(() => undefined);
  }
}
