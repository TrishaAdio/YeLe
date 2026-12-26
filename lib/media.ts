/** Upload rules shared by the admin panel (client) and the upload routes (server). */

import type { StorageMode } from "@/lib/storage/types";

export type MediaKind = "image" | "audio";

/**
 * direct  - the browser uploads straight to Vercel Blob (presigned URL).
 * proxied - the browser sends 3 MB chunks to our own route, which stores
 *           them (Netlify Blobs or the local ./.data folder) and serves
 *           them back from /api/media/<name>.
 */
export type UploadTarget = "direct" | "proxied";

type Rule = {
  /** Base name used in storage pathnames, e.g. media/photo.jpg */
  baseName: "photo" | "sound";
  /** Canonical content type -> file extension */
  types: Record<string, string>;
  accept: string;
};

const MB = 1024 * 1024;

/**
 * Netlify functions accept about 4.5 MB of binary data per request, so
 * proxied uploads are sent in chunks of this size.
 */
export const CHUNK_BYTES = 3 * MB;
export const PROXIED_MEDIA_PREFIX = "/api/media/";

export const MEDIA_RULES: Record<MediaKind, Rule> = {
  image: {
    baseName: "photo",
    types: {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "image/gif": "gif",
      "image/avif": "avif",
    },
    accept: "image/jpeg,image/png,image/webp,image/gif,image/avif",
  },
  audio: {
    baseName: "sound",
    types: {
      "audio/mpeg": "mp3",
      "audio/mp4": "m4a",
      "audio/aac": "aac",
      "audio/wav": "wav",
      "audio/ogg": "ogg",
      "audio/webm": "webm",
    },
    accept: "audio/*,.mp3,.m4a,.aac,.wav,.ogg,.webm",
  },
};

// Proxied media is streamed by a function on every cache miss, so it's kept
// smaller. Photos above the limit are resized in the browser before upload.
const MAX_BYTES: Record<UploadTarget, Record<MediaKind, number>> = {
  direct: { image: 20 * MB, audio: 40 * MB },
  proxied: { image: 4 * MB, audio: 10 * MB },
};

export function uploadTargetFor(mode: StorageMode): UploadTarget {
  return mode === "blob" ? "direct" : "proxied";
}

export function maxUploadBytes(kind: MediaKind, target: UploadTarget): number {
  return MAX_BYTES[target][kind];
}

export function uploadHint(kind: MediaKind, target: UploadTarget): string {
  if (kind === "image") return "JPG, PNG, WEBP or GIF. Big photos are resized automatically.";
  return `MP3 recommended (plays on every phone), up to ${MAX_BYTES[target].audio / MB} MB`;
}

const TYPE_ALIASES: Record<string, string> = {
  "image/jpg": "image/jpeg",
  "image/pjpeg": "image/jpeg",
  "audio/mp3": "audio/mpeg",
  "audio/x-mp3": "audio/mpeg",
  "audio/mpeg3": "audio/mpeg",
  "audio/x-mpeg": "audio/mpeg",
  "audio/x-wav": "audio/wav",
  "audio/wave": "audio/wav",
  "audio/vnd.wave": "audio/wav",
  "audio/x-m4a": "audio/mp4",
  "audio/m4a": "audio/mp4",
  "audio/x-aac": "audio/aac",
};

const EXTENSION_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  wav: "audio/wav",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  webm: "audio/webm",
};

/** Returns the canonical content type for an upload, or null if it isn't allowed. */
export function resolveMediaType(kind: MediaKind, file: { type: string; name: string }): string | null {
  let type = file.type.trim().toLowerCase().split(";")[0] ?? "";
  type = TYPE_ALIASES[type] ?? type;
  if (!type || !(type in MEDIA_RULES[kind].types)) {
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const fromExt = EXTENSION_TYPES[ext];
    if (fromExt && fromExt in MEDIA_RULES[kind].types) return fromExt;
    return null;
  }
  return type;
}

export function isAllowedContentType(kind: MediaKind, contentType: string): boolean {
  return contentType in MEDIA_RULES[kind].types;
}

/** Vercel Blob pathname the browser asks to upload to. */
export function mediaPathname(kind: MediaKind, contentType: string): string {
  const rule = MEDIA_RULES[kind];
  return `media/${rule.baseName}.${rule.types[contentType]}`;
}

/** Server-side check of the Vercel Blob pathname a client asks to upload to. */
export function parseMediaPathname(pathname: string): { kind: MediaKind; contentType: string } | null {
  const match = /^media\/(photo|sound)\.([a-z0-9]{2,5})$/.exec(pathname);
  if (!match) return null;
  return kindAndType(match[1], match[2]);
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const UUID_PATTERN = new RegExp(`^${UUID}$`);
const MEDIA_NAME_PATTERN = new RegExp(`^(photo|sound)-${UUID}\\.([a-z0-9]{2,5})$`);

export function isUploadId(value: string): boolean {
  return UUID_PATTERN.test(value);
}

/** File name of a proxied upload, e.g. photo-<uuid>.jpg */
export function proxiedMediaName(kind: MediaKind, id: string, contentType: string): string {
  const rule = MEDIA_RULES[kind];
  return `${rule.baseName}-${id}.${rule.types[contentType]}`;
}

export function parseProxiedMediaName(name: string): { kind: MediaKind; contentType: string } | null {
  const match = MEDIA_NAME_PATTERN.exec(name);
  if (!match) return null;
  return kindAndType(match[1], match[2]);
}

export function proxiedMediaUrl(name: string): string {
  return `${PROXIED_MEDIA_PREFIX}${name}`;
}

function kindAndType(base: string, ext: string): { kind: MediaKind; contentType: string } | null {
  const kind: MediaKind = base === "photo" ? "image" : "audio";
  const contentType = Object.entries(MEDIA_RULES[kind].types).find(([, value]) => value === ext)?.[0];
  return contentType ? { kind, contentType } : null;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < MB) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / MB).toFixed(1)} MB`;
}
