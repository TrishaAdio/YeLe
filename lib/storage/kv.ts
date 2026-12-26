/**
 * The small key-value surface that settings and proxied media need.
 * Implemented by Netlify Blobs (lib/storage/netlify.ts) and the local
 * ./.data folder (lib/storage/local.ts).
 */
export interface KeyValueStore {
  /** `fresh` asks for a strongly consistent read (Netlify defaults to eventual). */
  get(key: string, options?: { fresh?: boolean }): Promise<Uint8Array | null>;
  set(key: string, value: Uint8Array | string): Promise<void>;
  has(key: string): Promise<boolean>;
  /** Every key that starts with `prefix`. */
  list(prefix: string): Promise<string[]>;
  /** Deletes every key that starts with `prefix`. */
  deletePrefix(prefix: string): Promise<void>;
}
