"use server";

import { updateTag } from "next/cache";
import { cookies } from "next/headers";
import {
  SESSION_COOKIE,
  createSessionToken,
  isAdmin,
  isAdminPasswordSet,
  sessionCookieOptions,
  verifyPassword,
} from "@/lib/auth";
import { SITE_CONFIG_TAG, describeConfigError, isVercelBlobUrl, siteConfigSchema, type SiteConfig } from "@/lib/config";
import { persistSiteConfig, readSiteConfigFresh } from "@/lib/site-config";
import { getStorageMode } from "@/lib/storage/mode";

export type LoginState = { error: string | null; attempt: number };

export async function login(previous: LoginState, formData: FormData): Promise<LoginState> {
  const attempt = previous.attempt + 1;
  if (!isAdminPasswordSet()) {
    return { error: "ADMIN_PASSWORD isn't set on the server yet.", attempt };
  }
  const password = formData.get("password");
  if (typeof password !== "string" || password.length === 0 || password.length > 512) {
    return { error: "Enter your password.", attempt };
  }
  if (!verifyPassword(password)) {
    // Slow down guessing a little.
    await new Promise((resolve) => setTimeout(resolve, 800));
    return { error: "Wrong password. Try again.", attempt };
  }
  (await cookies()).set(SESSION_COOKIE, createSessionToken(Date.now()), sessionCookieOptions);
  return { error: null, attempt };
}

export async function logout(): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, "", { ...sessionCookieOptions, maxAge: 0 });
}

export type SaveResult =
  | { ok: true; config: SiteConfig; updatedAt: string }
  | { ok: false; error: string };

function friendlyStorageError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (error instanceof Error && error.name === "MissingBlobsEnvironmentError") {
    return "Netlify Blobs isn't available to this deploy. Trigger a new deploy in Netlify and try again.";
  }
  if (/private/i.test(message)) {
    return "Your Blob store is private. This site needs a Public Blob store: create one with Access set to Public, connect it to the project and redeploy.";
  }
  if (/credentials|token|access denied/i.test(message)) {
    return "Blob storage rejected the request. Reconnect the Blob store to this project and redeploy.";
  }
  return `Couldn't save: ${message}`;
}

export async function saveSiteConfig(input: unknown): Promise<SaveResult> {
  if (!(await isAdmin())) {
    return { ok: false, error: "Your session expired. Reload the page and log in again." };
  }

  const mode = getStorageMode();
  if (mode === "none") {
    return {
      ok: false,
      error: "Storage isn't connected. On Vercel, connect a public Blob store to this project, then redeploy.",
    };
  }

  const parsed = siteConfigSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: describeConfigError(parsed.error) };
  const next = parsed.data;

  // Files only work with the storage they were uploaded to.
  const wrongStorage = [next.revealImageUrl, next.revealAudioUrl].some(
    (url) => url !== null && (mode === "blob") !== isVercelBlobUrl(url),
  );
  if (wrongStorage) {
    return { ok: false, error: "A photo or sound was uploaded to a different storage. Remove it and upload it again." };
  }

  try {
    const previous = await readSiteConfigFresh()
      .then((result) => result.config)
      .catch(() => next);
    const updatedAt = await persistSiteConfig(next, previous);
    updateTag(SITE_CONFIG_TAG);
    return { ok: true, config: next, updatedAt };
  } catch (error) {
    console.error("[admin] Saving settings failed", error);
    return { ok: false, error: friendlyStorageError(error) };
  }
}
