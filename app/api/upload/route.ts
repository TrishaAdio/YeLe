import { issueSignedToken } from "@vercel/blob";
import { handleUploadPresigned, type HandleUploadPresignedBody } from "@vercel/blob/client";
import { isAdmin } from "@/lib/auth";
import { maxUploadBytes, parseMediaPathname } from "@/lib/media";
import { getStorageMode } from "@/lib/storage/mode";

const URL_LIFETIME_MS = 15 * 60 * 1000;
const YEAR_SECONDS = 60 * 60 * 24 * 365;

/** Lets the admin panel check, with a readable error, that uploads can start. */
export async function GET() {
  if (getStorageMode() !== "blob") {
    return Response.json({ error: "Vercel Blob isn't connected." }, { status: 400 });
  }
  if (!(await isAdmin())) {
    return Response.json({ error: "Not authorized" }, { status: 401 });
  }
  return Response.json({ ready: true }, { headers: { "cache-control": "no-store" } });
}

/**
 * Issues presigned upload URLs so the admin's browser can send photos and
 * sounds straight to Vercel Blob (no 4.5 MB function body limit). Works with
 * the default OIDC store connection as well as a read-write token.
 */
export async function POST(request: Request) {
  if (getStorageMode() !== "blob") {
    return Response.json({ error: "Vercel Blob isn't connected." }, { status: 400 });
  }
  if (!(await isAdmin())) {
    return Response.json({ error: "Not authorized" }, { status: 401 });
  }

  let body: HandleUploadPresignedBody;
  try {
    body = (await request.json()) as HandleUploadPresignedBody;
  } catch {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
  // This route never asks Blob for completion callbacks, so the only valid
  // request is one for a new upload URL.
  if (body?.type !== "blob.generate-presigned-url") {
    return Response.json({ error: "Unsupported request" }, { status: 400 });
  }

  try {
    const result = await handleUploadPresigned({
      body,
      request,
      // The key only verifies completion callbacks, which are rejected above.
      webhookPublicKey: process.env.BLOB_WEBHOOK_PUBLIC_KEY || "callbacks-not-used",
      getSignedToken: async (pathname) => {
        const target = parseMediaPathname(pathname);
        if (!target) throw new Error("Invalid upload path");
        const maxBytes = maxUploadBytes(target.kind, "direct");
        const validUntil = Date.now() + URL_LIFETIME_MS;
        const token = await issueSignedToken({
          pathname,
          operations: ["put"],
          allowedContentTypes: [target.contentType],
          maximumSizeInBytes: maxBytes,
          validUntil,
        });
        return {
          token,
          urlOptions: {
            allowedContentTypes: [target.contentType],
            maximumSizeInBytes: maxBytes,
            addRandomSuffix: true,
            allowOverwrite: false,
            cacheControlMaxAge: YEAR_SECONDS,
            validUntil,
          },
        };
      },
    });
    return Response.json(result);
  } catch (error) {
    console.error("[upload] Could not prepare upload", error);
    const message = error instanceof Error ? error.message : "Upload failed";
    return Response.json({ error: message }, { status: 400 });
  }
}
