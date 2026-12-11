import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const SESSION_COOKIE = "spark_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 90; // 90 Tage (Sekunden)

function getSecret(): string {
  const explicit = process.env.AUTH_SECRET;
  if (explicit && explicit.length > 0) return explicit;
  const pw = process.env.APP_PASSWORD;
  if (!pw) throw new Error("APP_PASSWORD ist nicht gesetzt.");
  return createHash("sha256").update(`spark-session-secret:${pw}`).digest("hex");
}

function hmac(data: string): string {
  return createHmac("sha256", getSecret()).update(data).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function verifyPassword(input: string): boolean {
  const pw = process.env.APP_PASSWORD;
  if (!pw) return false;
  return safeEqual(input, pw);
}

/** Token: `<expiresAtMs>.<hmac>` – Signatur bindet auch an das aktuelle Passwort. */
export function createSessionToken(): string {
  const exp = Date.now() + SESSION_MAX_AGE * 1000;
  const payload = `v1.${exp}`;
  return `${payload}.${hmac(payload)}`;
}

export function verifySessionToken(token: string | undefined | null): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  try {
    return safeEqual(parts[2], hmac(`${parts[0]}.${parts[1]}`));
  } catch {
    return false;
  }
}

export async function isAuthenticated(): Promise<boolean> {
  const store = await cookies();
  return verifySessionToken(store.get(SESSION_COOKIE)?.value);
}

/** Geheimer Realtime-Channel-Name – nur für authentifizierte Clients. */
export function getChannelName(): string {
  return `spark-${createHmac("sha256", getSecret()).update("realtime-channel").digest("hex").slice(0, 40)}`;
}

export function unauthorized(): Response {
  return Response.json({ error: "Nicht autorisiert" }, { status: 401 });
}
