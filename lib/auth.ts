import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { io } from "next/cache";
import { cookies } from "next/headers";

export const SESSION_COOKIE = "baap_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export function isAdminPasswordSet(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD);
}

// Sessions are signed with a key derived from ADMIN_PASSWORD (plus the
// optional SESSION_SECRET), so changing the password logs everyone out.
function signingKey(): Buffer | null {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return null;
  return createHash("sha256")
    .update(`baap-session-v1\u0000${process.env.SESSION_SECRET ?? ""}\u0000${password}`)
    .digest();
}

function sign(payload: string, key: Buffer): string {
  return createHmac("sha256", key).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function verifyPassword(candidate: string): boolean {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return false;
  // Hash both sides so the comparison is constant-time regardless of length.
  const a = createHash("sha256").update(candidate).digest();
  const b = createHash("sha256").update(password).digest();
  return timingSafeEqual(a, b);
}

export function createSessionToken(now: number): string {
  const key = signingKey();
  if (!key) throw new Error("ADMIN_PASSWORD is not set");
  const payload = `v1.${now + SESSION_TTL_SECONDS * 1000}`;
  return `${payload}.${sign(payload, key)}`;
}

export function isValidSessionToken(token: string | undefined, now: number): boolean {
  const key = signingKey();
  if (!key || !token) return false;
  const [version, expires, signature] = token.split(".");
  if (version !== "v1" || !expires || !signature) return false;
  const expiresAt = Number(expires);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= now) return false;
  return safeEqual(signature, sign(`v1.${expires}`, key));
}

export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_TTL_SECONDS,
};

/** Reads the session cookie. Call only from request-time code. */
export async function isAdmin(): Promise<boolean> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  // The expiry check reads the clock, so keep it out of any prerender.
  await io();
  return isValidSessionToken(token, Date.now());
}
