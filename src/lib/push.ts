import "server-only";
import { sendNotification, WebPushError, type PushSubscription } from "web-push";
import { getServiceClient } from "./supabase-server";
import type { Role } from "./tasks";

export interface PushPayload {
  title: string;
  body: string;
  tag?: string;
  url?: string;
}

interface VapidDetails {
  subject: string;
  publicKey: string;
  privateKey: string;
}

/** `null`, wenn VAPID nicht konfiguriert ist → Push wird still übersprungen. */
export function getVapid(): VapidDetails | null {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  return {
    subject: process.env.VAPID_SUBJECT || "mailto:spark@example.com",
    publicKey,
    privateKey,
  };
}

export const isPushConfigured = () => getVapid() !== null;

interface SubscriptionRow {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

async function sendTo(rows: SubscriptionRow[], payload: PushPayload): Promise<number> {
  const vapid = getVapid();
  if (!vapid || rows.length === 0) return 0;

  const body = JSON.stringify(payload);
  const gone: string[] = [];
  const results = await Promise.allSettled(
    rows.map((row) => {
      const sub: PushSubscription = { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } };
      return sendNotification(sub, body, { vapidDetails: vapid, TTL: 60 * 60 * 12, urgency: "normal" });
    }),
  );
  let sent = 0;
  results.forEach((r, i) => {
    if (r.status === "fulfilled") {
      sent++;
      return;
    }
    const err = r.reason;
    if (err instanceof WebPushError && (err.statusCode === 404 || err.statusCode === 410)) {
      gone.push(rows[i].id);
    } else {
      console.error("[push] Senden fehlgeschlagen:", err instanceof Error ? err.message : err);
    }
  });

  // Abgelaufene / abgemeldete Subscriptions aufräumen.
  if (gone.length > 0) {
    const { error } = await getServiceClient().from("push_subscriptions").delete().in("id", gone);
    if (error) console.error("[push] Aufräumen fehlgeschlagen:", error.message);
  }
  return sent;
}

/** Sendet an alle Geräte der Zielrollen. Liefert die Anzahl erfolgreicher Zustellungen. */
export async function sendPushToRoles(roles: Role[], payload: PushPayload): Promise<number> {
  if (!isPushConfigured() || roles.length === 0) return 0;
  const { data, error } = await getServiceClient()
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .in("role", [...new Set(roles)]);
  if (error) {
    console.error("[push] Subscriptions laden fehlgeschlagen:", error.message);
    return 0;
  }
  return sendTo((data ?? []) as SubscriptionRow[], payload);
}

/** Sendet an genau ein Gerät (per Endpoint, z. B. Test-Push). */
export async function sendPushToEndpoint(endpoint: string, payload: PushPayload): Promise<number> {
  if (!isPushConfigured()) return 0;
  const { data, error } = await getServiceClient()
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("endpoint", endpoint);
  if (error) {
    console.error("[push] Subscription laden fehlgeschlagen:", error.message);
    return 0;
  }
  return sendTo((data ?? []) as SubscriptionRow[], payload);
}

/** Zielrollen für eine Aufgabe, die `assigned_to` gehört. */
export function rolesFor(assigned: "owner" | "partner" | "both"): Role[] {
  return assigned === "both" ? ["owner", "partner"] : [assigned];
}
