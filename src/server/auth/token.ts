/**
 * Signed session tokens: `<base64url(payload)>.<base64url(hmac-sha256)>`.
 *
 * Uses Web Crypto only, so the same code runs in the proxy, route handlers and tests.
 */
import { isRole, type Role } from "./roles";

export const SESSION_COOKIE = "driveguru_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

/** "guardian": a parent signed in with the guardian email; `sub` is still the learner's account. */
export type Viewer = "guardian";

export type SessionPayload = { sub: string; role: Role; exp: number; viewer?: Viewer };

const encoder = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hmacKey(secret: string) {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function signSession(
  user: { id: string; role: Role; viewer?: Viewer },
  secret: string,
  now = Date.now(),
): Promise<string> {
  const payload: SessionPayload = {
    sub: user.id,
    role: user.role,
    exp: Math.floor(now / 1000) + SESSION_TTL_SECONDS,
    ...(user.viewer ? { viewer: user.viewer } : {}),
  };
  const body = b64url(encoder.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(body));
  return `${body}.${b64url(new Uint8Array(sig))}`;
}

/** The verified payload, or null when the token is missing, forged or expired. */
export async function verifySession(
  token: string | undefined,
  secret: string,
  now = Date.now(),
): Promise<SessionPayload | null> {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  try {
    const ok = await crypto.subtle.verify(
      "HMAC",
      await hmacKey(secret),
      fromB64url(sig),
      encoder.encode(body),
    );
    if (!ok) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromB64url(body))) as SessionPayload;
    if (typeof payload.sub !== "string" || !isRole(payload.role)) return null;
    // Tokens issued before guardian sessions have no viewer; anything unknown is treated as the learner.
    if (payload.viewer !== "guardian") delete payload.viewer;
    return payload.exp * 1000 > now ? payload : null;
  } catch {
    return null;
  }
}
