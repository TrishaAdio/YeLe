"use client";

import { uploadPresigned } from "@vercel/blob/client";
import { CHUNK_BYTES, mediaPathname, type MediaKind, type UploadTarget } from "@/lib/media";

type Progress = (percent: number) => void;

// ------------------------------------------------------------ Vercel Blob

async function uploadDirect(file: Blob, kind: MediaKind, contentType: string, onProgress: Progress) {
  // The Blob client only reports a generic error if the route refuses, so ask first.
  const check = await fetch("/api/upload", { cache: "no-store" });
  if (!check.ok) {
    const body = (await check.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `Uploads aren't available right now (HTTP ${check.status}).`);
  }
  const result = await uploadPresigned(mediaPathname(kind, contentType), file, {
    access: "public",
    handleUploadUrl: "/api/upload",
    contentType,
    onUploadProgress: ({ percentage }) => onProgress(Math.round(percentage)),
  });
  return result.url;
}

// -------------------------------------------- Netlify Blobs / local files

class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function postChunk(form: FormData, onLoaded: (bytes: number) => void): Promise<{ url?: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/media-upload");
    xhr.upload.onprogress = (event) => onLoaded(event.loaded);
    xhr.onload = () => {
      let body: { url?: string; error?: string } = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        // handled below
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(body);
      else reject(new HttpError(body.error ?? `Upload failed (HTTP ${xhr.status})`, xhr.status));
    };
    xhr.onerror = () => reject(new HttpError("Network error while uploading.", 0));
    xhr.send(form);
  });
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function uploadProxied(file: Blob, kind: MediaKind, contentType: string, onProgress: Progress) {
  const id = crypto.randomUUID();
  const total = Math.ceil(file.size / CHUNK_BYTES);
  let url: string | undefined;

  for (let index = 0; index < total; index += 1) {
    const start = index * CHUNK_BYTES;
    const chunk = file.slice(start, Math.min(file.size, start + CHUNK_BYTES));
    const form = new FormData();
    form.append("kind", kind);
    form.append("id", id);
    form.append("type", contentType);
    form.append("index", String(index));
    form.append("total", String(total));
    form.append("size", String(file.size));
    form.append("chunk", chunk, "chunk");

    // Retry network errors and server hiccups (cold starts, timeouts) twice.
    for (let attempt = 0; ; attempt += 1) {
      try {
        const result = await postChunk(form, (loaded) =>
          onProgress(Math.min(99, Math.round(((start + Math.min(loaded, chunk.size)) / file.size) * 100))),
        );
        url = result.url ?? url;
        break;
      } catch (error) {
        const retryable = error instanceof HttpError && (error.status === 0 || error.status >= 500);
        if (!retryable || attempt >= 2) throw error;
        await sleep(800 * (attempt + 1));
      }
    }
  }
  if (!url) throw new Error("The upload didn't finish. Please try again.");
  onProgress(100);
  return url;
}

export function uploadMedia(
  target: UploadTarget,
  file: Blob,
  kind: MediaKind,
  contentType: string,
  onProgress: Progress,
): Promise<string> {
  return target === "direct"
    ? uploadDirect(file, kind, contentType, onProgress)
    : uploadProxied(file, kind, contentType, onProgress);
}

// --------------------------------------------------------- photo resizing

async function decode(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
  } catch {
    // Older Safari: decode through an <img>, which also applies EXIF rotation.
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) };
  }
}

/**
 * Re-encodes a photo as a JPEG that fits in `maxBytes`, trying smaller sizes
 * and qualities in turn. 2560 px on the long side is still sharp on any
 * phone screen. Returns null if the photo can't be decoded or made to fit.
 */
export async function shrinkPhoto(file: Blob, maxBytes: number): Promise<Blob | null> {
  let image;
  try {
    image = await decode(file);
  } catch {
    return null;
  }
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    for (const longSide of [2560, 2048, 1600, 1280]) {
      const scale = Math.min(1, longSide / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      // Transparent areas turn black, matching the reveal background.
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image.source, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.86, 0.76, 0.66]) {
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
        if (blob && blob.size <= maxBytes) return blob;
      }
    }
    return null;
  } finally {
    image.close();
  }
}
