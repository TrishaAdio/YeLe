import { getProxiedStore, serveMedia } from "@/lib/storage/proxied";

/** Serves photos and sounds stored in Netlify Blobs or ./.data. */
export async function GET(request: Request, ctx: RouteContext<"/api/media/[name]">) {
  const { name } = await ctx.params;
  const store = getProxiedStore();
  if (!store) return new Response("Not found", { status: 404 });
  try {
    return await serveMedia(store, name, request);
  } catch (error) {
    console.error("[media] Could not read", name, error);
    return new Response("Storage error", { status: 503, headers: { "retry-after": "5" } });
  }
}
