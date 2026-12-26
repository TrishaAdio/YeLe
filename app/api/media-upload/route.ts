import { isAdmin } from "@/lib/auth";
import { CHUNK_BYTES, isAllowedContentType, isUploadId, type MediaKind } from "@/lib/media";
import { UploadError, getProxiedStore, saveChunk } from "@/lib/storage/proxied";

function int(value: FormDataEntryValue | null): number {
  return typeof value === "string" && /^\d{1,10}$/.test(value) ? Number(value) : -1;
}

/**
 * Receives uploads in chunks of up to 3 MB (Netlify functions accept about
 * 4.5 MB of binary data per request) and stores them in Netlify Blobs or
 * ./.data. Vercel uploads go straight to Vercel Blob through /api/upload.
 */
export async function POST(request: Request) {
  const store = getProxiedStore();
  if (!store) {
    return Response.json({ error: "This upload route isn't used with the current storage." }, { status: 404 });
  }
  if (!(await isAdmin())) {
    return Response.json({ error: "Not authorized" }, { status: 401 });
  }

  const form = await request.formData().catch(() => null);
  const kind = form?.get("kind");
  const id = form?.get("id");
  const contentType = form?.get("type");
  const chunk = form?.get("chunk");
  if (
    !form ||
    (kind !== "image" && kind !== "audio") ||
    typeof id !== "string" ||
    !isUploadId(id) ||
    typeof contentType !== "string" ||
    !isAllowedContentType(kind as MediaKind, contentType) ||
    !(chunk instanceof Blob) ||
    chunk.size > CHUNK_BYTES
  ) {
    return Response.json({ error: "Invalid upload" }, { status: 400 });
  }

  try {
    const url = await saveChunk(store, {
      kind,
      id,
      contentType,
      index: int(form.get("index")),
      total: int(form.get("total")),
      size: int(form.get("size")),
      data: new Uint8Array(await chunk.arrayBuffer()),
    });
    return Response.json(url ? { url } : { ok: true });
  } catch (error) {
    if (error instanceof UploadError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    console.error("[media-upload] Could not store chunk", error);
    return Response.json({ error: "Storage didn't accept the file. Please try again." }, { status: 500 });
  }
}
