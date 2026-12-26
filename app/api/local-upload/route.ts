import { isAdmin } from "@/lib/auth";
import { MEDIA_RULES, formatBytes, resolveMediaType } from "@/lib/media";
import { saveMedia } from "@/lib/storage/local";
import { getStorageMode } from "@/lib/storage/mode";

/** Upload endpoint for local storage mode (npm run dev / self-hosting). */
export async function POST(request: Request) {
  if (getStorageMode() !== "local") {
    return new Response("Not found", { status: 404 });
  }
  if (!(await isAdmin())) {
    return Response.json({ error: "Not authorized" }, { status: 401 });
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const kind = form?.get("kind");
  if (!(file instanceof File) || (kind !== "image" && kind !== "audio")) {
    return Response.json({ error: "Invalid upload" }, { status: 400 });
  }

  const contentType = resolveMediaType(kind, file);
  if (!contentType) {
    return Response.json({ error: "This file type isn't supported." }, { status: 415 });
  }
  const { maxBytes } = MEDIA_RULES[kind];
  if (file.size > maxBytes) {
    return Response.json({ error: `File is too large (max ${formatBytes(maxBytes)}).` }, { status: 413 });
  }

  const url = await saveMedia(kind, contentType, await file.arrayBuffer());
  return Response.json({ url });
}
