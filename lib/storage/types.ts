import { z } from "zod";

/**
 * blob    - Vercel Blob (Vercel, or anywhere with BLOB_READ_WRITE_TOKEN).
 * netlify - Netlify Blobs, picked automatically when running on Netlify.
 * local   - Files in ./.data, used by `npm run dev` without other storage,
 *           or when STORAGE_DRIVER=local is set (self-hosting).
 * none    - Nothing is saved; the site runs on the built-in defaults.
 */
export type StorageMode = "blob" | "netlify" | "local" | "none";

export const storedConfigSchema = z.object({
  version: z.literal(1),
  updatedAt: z.string(),
  config: z.unknown(),
});

/** What we persist. `config` is normalized on read so old saves keep working. */
export type StoredConfig = z.infer<typeof storedConfigSchema>;
