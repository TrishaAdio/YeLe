/** Upload rules shared by the admin panel (client) and the upload routes (server). */

export type MediaKind = "image" | "audio";

type Rule = {
  /** Base name used in the storage pathname, e.g. media/photo.jpg */
  baseName: "photo" | "sound";
  maxBytes: number;
  /** Canonical content type -> file extension */
  types: Record<string, string>;
  accept: string;
  hint: string;
};

const MB = 1024 * 1024;

export const MEDIA_RULES: Record<MediaKind, Rule> = {
  image: {
    baseName: "photo",
    maxBytes: 20 * MB,
    types: {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "image/gif": "gif",
      "image/avif": "avif",
    },
    accept: "image/jpeg,image/png,image/webp,image/gif,image/avif",
    hint: "JPG, PNG, WEBP or GIF, up to 20 MB",
  },
  audio: {
    baseName: "sound",
    maxBytes: 40 * MB,
    types: {
      "audio/mpeg": "mp3",
      "audio/mp4": "m4a",
      "audio/aac": "aac",
      "audio/wav": "wav",
      "audio/ogg": "ogg",
      "audio/webm": "webm",
    },
    accept: "audio/*,.mp3,.m4a,.aac,.wav,.ogg,.webm",
    hint: "MP3 recommended (plays on every phone), up to 40 MB",
  },
};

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

export function mediaPathname(kind: MediaKind, contentType: string): string {
  const rule = MEDIA_RULES[kind];
  return `media/${rule.baseName}.${rule.types[contentType]}`;
}

/** Server-side check of the pathname a client asks to upload to. */
export function parseMediaPathname(pathname: string): { kind: MediaKind; contentType: string } | null {
  const match = /^media\/(photo|sound)\.([a-z0-9]{2,5})$/.exec(pathname);
  if (!match) return null;
  const kind: MediaKind = match[1] === "photo" ? "image" : "audio";
  const contentType = Object.entries(MEDIA_RULES[kind].types).find(([, ext]) => ext === match[2])?.[0];
  return contentType ? { kind, contentType } : null;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < MB) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / MB).toFixed(1)} MB`;
}
