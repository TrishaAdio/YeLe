import "server-only";

/**
 * blob  - Vercel Blob (production). Connected stores provide BLOB_STORE_ID (OIDC)
 *         and/or BLOB_READ_WRITE_TOKEN automatically.
 * local - Files in ./.data, used by `npm run dev` without Blob credentials,
 *         or when STORAGE_DRIVER=local is set (self-hosting / local testing).
 * none  - Nothing is saved; the site runs on the built-in defaults.
 */
export type StorageMode = "blob" | "local" | "none";

export function getStorageMode(): StorageMode {
  if (process.env.STORAGE_DRIVER === "local") return "local";
  if (process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN) return "blob";
  if (process.env.NODE_ENV === "development") return "local";
  return "none";
}
