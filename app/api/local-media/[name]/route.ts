import { readMedia } from "@/lib/storage/local";
import { getStorageMode } from "@/lib/storage/mode";

/** Serves files saved in local storage mode, with Range support for iOS audio. */
export async function GET(request: Request, ctx: RouteContext<"/api/local-media/[name]">) {
  const { name } = await ctx.params;
  if (getStorageMode() !== "local") {
    return new Response("Not found", { status: 404 });
  }
  const media = await readMedia(name);
  if (!media) {
    return new Response("Not found", { status: 404 });
  }

  const size = media.data.length;
  const headers = {
    "content-type": media.contentType,
    "accept-ranges": "bytes",
    // File names contain a random id and never change.
    "cache-control": "public, max-age=31536000, immutable",
  };

  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (range && (range[1] || range[2])) {
    let start: number;
    let end: number;
    if (range[1]) {
      start = Number(range[1]);
      end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    } else {
      start = Math.max(0, size - Number(range[2]));
      end = size - 1;
    }
    if (start > end || start >= size) {
      return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
    }
    return new Response(new Uint8Array(media.data.subarray(start, end + 1)), {
      status: 206,
      headers: { ...headers, "content-range": `bytes ${start}-${end}/${size}`, "content-length": String(end - start + 1) },
    });
  }

  return new Response(new Uint8Array(media.data), { headers: { ...headers, "content-length": String(size) } });
}
