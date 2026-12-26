import "server-only";

import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type { KeyValueStore } from "./kv";

// Local storage keeps everything in ./.data (gitignored). It's meant for
// `npm run dev` and self-hosting; serverless filesystems are read-only.
const DATA_DIR = path.join(/* turbopackIgnore: true */ process.cwd(), ".data");

// Keys are built by our own code from validated names; this check makes sure
// a key can never point outside DATA_DIR.
const SAFE_KEY = /^[a-z0-9][a-z0-9._-]*(\/[a-z0-9][a-z0-9._-]*)*\/?$/;

function resolveKey(key: string): string {
  if (!SAFE_KEY.test(key)) throw new Error(`Invalid storage key: ${key}`);
  return path.join(DATA_DIR, ...key.split("/").filter(Boolean));
}

function isNotFound(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT";
}

async function walk(dir: string, prefix: string, out: string[]): Promise<void> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (error) {
    if (isNotFound(error)) return;
    throw error;
  }
  for (const entry of entries) {
    if (entry.name.endsWith(".tmp")) continue;
    const key = `${prefix}${entry.name}`;
    if (entry.isDirectory()) await walk(path.join(dir, entry.name), `${key}/`, out);
    else out.push(key);
  }
}

export const localStore: KeyValueStore = {
  async get(key) {
    try {
      return new Uint8Array(await readFile(resolveKey(key)));
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  },

  async set(key, value) {
    const target = resolveKey(key);
    await mkdir(path.dirname(target), { recursive: true });
    // Write to a temp file and rename, so readers never see half a file.
    const temp = `${target}.${randomUUID()}.tmp`;
    await writeFile(temp, value);
    await rename(temp, target);
  },

  async has(key) {
    try {
      await stat(resolveKey(key));
      return true;
    } catch (error) {
      if (isNotFound(error)) return false;
      throw error;
    }
  },

  async list(prefix) {
    const keys: string[] = [];
    const dirPrefix = prefix.endsWith("/") ? prefix : prefix.slice(0, prefix.lastIndexOf("/") + 1);
    const dir = dirPrefix ? resolveKey(dirPrefix) : DATA_DIR;
    await walk(dir, dirPrefix, keys);
    return keys.filter((key) => key.startsWith(prefix));
  },

  async deletePrefix(prefix) {
    if (prefix.endsWith("/")) {
      await rm(resolveKey(prefix), { recursive: true, force: true });
      return;
    }
    for (const key of await this.list(prefix)) {
      await rm(resolveKey(key), { force: true });
    }
  },
};
