import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { Role } from "./tasks";

export type { Role } from "./tasks";

export const SESSION_COOKIE = "spark_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 90; // 90 Tage (Sekunden)

export interface Session {
  role: Role;
}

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

function partnerPassword(): string | null {
  const pw = process.env.PARTNER_PASSWORD;
  return pw && pw.length > 0 ? pw : null;
}

/** Prüft beide Passwörter und liefert die zugehörige Rolle (oder `null`). */
export function verifyPassword(input: string): Role | null {
  const owner = process.env.APP_PASSWORD;
  if (!owner) return null;
  // Beide Vergleiche immer ausführen → kein Timing-Unterschied zwischen den Rollen.
  const isOwner = safeEqual(input, owner);
  const partner = partnerPassword();
  const isPartner = partner !== null && partner !== owner && safeEqual(input, partner);
  if (isOwner) return "owner";
  if (isPartner) return "partner";
  return null;
}

/**
 * Partner-Sessions sind zusätzlich an das aktuelle PARTNER_PASSWORD gebunden:
 * Ändern oder Entfernen des Passworts meldet die Partnerin überall ab.
 */
function roleBinding(role: Role): string {
  if (role === "owner") return "";
  const pw = partnerPassword() ?? "";
  return `.${createHash("sha256").update(`spark-partner:${pw}`).digest("base64url")}`;
}

/** Token: `v2.<role>.<expiresAtMs>.<hmac>` – Signatur bindet an Secret (und ggf. Partner-Passwort). */
export function createSessionToken(role: Role): string {
  const exp = Date.now() + SESSION_MAX_AGE * 1000;
  const payload = `v2.${role}.${exp}`;
  return `${payload}.${hmac(payload + roleBinding(role))}`;
}

export function verifySessionToken(token: string | undefined | null): Session | null {
  if (!token) return null;
  const parts = token.split(".");
  try {
    // Alte Tokens (vor dem Rollen-System) gab es nur für den Owner.
    if (parts.length === 3 && parts[0] === "v1") {
      const exp = Number(parts[1]);
      if (!Number.isFinite(exp) || exp < Date.now()) return null;
      return safeEqual(parts[2], hmac(`${parts[0]}.${parts[1]}`)) ? { role: "owner" } : null;
    }
    if (parts.length !== 4 || parts[0] !== "v2") return null;
    const role = parts[1];
    if (role !== "owner" && role !== "partner") return null;
    if (role === "partner" && !partnerPassword()) return null;
    const exp = Number(parts[2]);
    if (!Number.isFinite(exp) || exp < Date.now()) return null;
    const payload = `${parts[0]}.${parts[1]}.${parts[2]}`;
    return safeEqual(parts[3], hmac(payload + roleBinding(role))) ? { role } : null;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  return verifySessionToken(store.get(SESSION_COOKIE)?.value);
}

export async function isAuthenticated(): Promise<boolean> {
  return (await getSession()) !== null;
}

export function getDisplayNames(): { ownerName: string; partnerName: string } {
  return {
    ownerName: process.env.OWNER_NAME?.trim() || "Ich",
    partnerName: process.env.PARTNER_NAME?.trim() || "Partnerin",
  };
}

/** Geheime Realtime-Channel-Namen – nur für berechtigte Clients. */
export function getChannelName(scope: "ideas" | "tasks"): string {
  // „ideas“ behält den bisherigen Namen → bestehende Clients bleiben kompatibel.
  const label = scope === "ideas" ? "realtime-channel" : "realtime-channel:tasks";
  return `spark-${createHmac("sha256", getSecret()).update(label).digest("hex").slice(0, 40)}`;
}

export function unauthorized(): Response {
  return Response.json({ error: "Nicht autorisiert" }, { status: 401 });
}

export function forbidden(): Response {
  return Response.json({ error: "Kein Zugriff" }, { status: 403 });
}

/** Für Route-Handler: liefert die Session oder eine fertige 401/403-Antwort. */
export async function requireSession(
  ...roles: Role[]
): Promise<{ session: Session; error?: undefined } | { session?: undefined; error: Response }> {
  const session = await getSession();
  if (!session) return { error: unauthorized() };
  if (roles.length > 0 && !roles.includes(session.role)) return { error: forbidden() };
  return { session };
}
