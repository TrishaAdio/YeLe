"use client";

import { uploadPresigned } from "@vercel/blob/client";
import { useRef, useState, type DragEvent } from "react";
import { DEFAULT_REVEAL_SOUND } from "@/lib/config";
import { MEDIA_RULES, formatBytes, mediaPathname, resolveMediaType, type MediaKind } from "@/lib/media";
import { ImageIcon, MusicIcon } from "./icons";

type StorageMode = "blob" | "local" | "none";

type Props = {
  kind: MediaKind;
  url: string | null;
  storageMode: StorageMode;
  onChange: (url: string | null) => void;
};

function uploadLocal(file: File, kind: MediaKind, onProgress: (percent: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/local-upload");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      let body: { url?: string; error?: string } = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        // handled below
      }
      if (xhr.status >= 200 && xhr.status < 300 && body.url) resolve(body.url);
      else reject(new Error(body.error ?? `Upload failed (HTTP ${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error("Network error while uploading."));
    const form = new FormData();
    form.append("file", file);
    form.append("kind", kind);
    xhr.send(form);
  });
}

async function uploadToBlob(file: File, kind: MediaKind, contentType: string, onProgress: (percent: number) => void) {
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

export function MediaField({ kind, url, storageMode, onChange }: Props) {
  const rule = MEDIA_RULES[kind];
  const inputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [fileInfo, setFileInfo] = useState<string | null>(null);
  const canUpload = storageMode !== "none";
  const isImage = kind === "image";

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    const contentType = resolveMediaType(kind, file);
    if (!contentType) {
      setError(`That file type isn't supported. ${rule.hint}.`);
      return;
    }
    if (file.size > rule.maxBytes) {
      setError(`That file is ${formatBytes(file.size)}. The limit is ${formatBytes(rule.maxBytes)}.`);
      return;
    }
    setProgress(0);
    try {
      const uploaded =
        storageMode === "blob"
          ? await uploadToBlob(file, kind, contentType, setProgress)
          : await uploadLocal(file, kind, setProgress);
      setFileInfo(`${file.name} · ${formatBytes(file.size)}`);
      onChange(uploaded);
    } catch (uploadError) {
      console.error(uploadError);
      const message = uploadError instanceof Error ? uploadError.message.replace(/^Vercel Blob: /, "") : "";
      setError(
        /not authorized/i.test(message)
          ? "Your session expired. Reload the page and log in again."
          : `Upload failed: ${message || "please try again."}`,
      );
    } finally {
      setProgress(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  function onDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setDragging(false);
    if (progress !== null || !canUpload) return;
    void handleFile(event.dataTransfer.files?.[0]);
  }

  const picker = (
    <input
      ref={inputRef}
      type="file"
      accept={rule.accept}
      className="sr-only"
      disabled={!canUpload || progress !== null}
      onChange={(event) => void handleFile(event.target.files?.[0])}
    />
  );

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium text-neutral-800">{isImage ? "Full-screen photo" : "Sound"}</span>

      {url ? (
        <div
          className={`overflow-hidden rounded-2xl border bg-neutral-50 transition ${dragging ? "border-neutral-950" : "border-neutral-200"}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          {isImage ? (
            // eslint-disable-next-line @next/next/no-img-element -- admin preview of an uploaded file
            <img src={url} alt="Uploaded surprise photo" className="aspect-[4/3] w-full bg-neutral-900 object-contain" />
          ) : (
            <div className="flex items-center gap-3 p-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-neutral-950 text-white">
                <MusicIcon />
              </span>
              <audio controls preload="metadata" src={url} className="h-10 w-full min-w-0" />
            </div>
          )}
          <div className="flex items-center justify-between gap-2 border-t border-neutral-200 bg-white px-3 py-2">
            <span className="truncate text-xs text-neutral-500">{fileInfo ?? (isImage ? "Current photo" : "Current sound")}</span>
            <div className="flex shrink-0 gap-1">
              <label
                className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-100 ${!canUpload ? "pointer-events-none opacity-40" : ""}`}
              >
                Replace
                {picker}
              </label>
              <button
                type="button"
                onClick={() => {
                  setFileInfo(null);
                  onChange(null);
                }}
                className="rounded-full px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      ) : (
        <label
          className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-9 text-center transition ${
            dragging ? "border-neutral-950 bg-neutral-100" : "border-neutral-300 bg-neutral-50/60 hover:border-neutral-500"
          } ${!canUpload ? "pointer-events-none opacity-50" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <span className="grid size-12 place-items-center rounded-2xl bg-white text-neutral-700 shadow-sm">
            {isImage ? <ImageIcon className="size-6" /> : <MusicIcon className="size-6" />}
          </span>
          <span className="text-sm font-semibold text-neutral-900">
            {isImage ? "Drop a photo or tap to upload" : "Drop a sound or tap to upload"}
          </span>
          <span className="text-xs text-neutral-500">{rule.hint}</span>
          {picker}
        </label>
      )}

      {progress !== null && (
        <div className="flex items-center gap-3" role="status">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-neutral-200">
            <div className="h-full rounded-full bg-neutral-950 transition-[width] duration-200" style={{ width: `${progress}%` }} />
          </div>
          <span className="w-10 text-right font-mono text-xs text-neutral-600">{progress}%</span>
        </div>
      )}
      {error && (
        <p className="text-xs text-red-600" role="alert">
          {error}
        </p>
      )}
      {!url && !isImage && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
          <span>Until you upload one, this chime plays:</span>
          <audio controls preload="none" src={DEFAULT_REVEAL_SOUND} className="h-8 max-w-56" />
        </div>
      )}
      {!url && isImage && (
        <p className="text-xs text-neutral-500">Until you upload one, visitors see a confetti &ldquo;You made it!&rdquo; screen.</p>
      )}
    </div>
  );
}
