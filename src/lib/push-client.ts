"use client";

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

export const pushSupported = () =>
  typeof window !== "undefined" &&
  window.isSecureContext &&
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;

export const pushConfigured = () => VAPID_PUBLIC_KEY.length > 0;

export function isIOS(): boolean {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

export function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator) || !window.isSecureContext) return null;
  try {
    return await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  } catch {
    return null;
  }
}

async function getRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!pushSupported()) return null;
  return (await navigator.serviceWorker.getRegistration("/")) ?? (await registerServiceWorker());
}

export async function getSubscription(): Promise<PushSubscription | null> {
  const reg = await getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

async function post(url: string, body: unknown, method = "POST"): Promise<void> {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error ?? `Fehler ${res.status}`);
  }
}

/** Meldet die (bestehende) Subscription beim Server an – z. B. nach Login mit anderer Rolle. */
export async function syncSubscription(sub: PushSubscription): Promise<void> {
  await post("/api/push/subscribe", sub.toJSON());
}

/** Fragt die Berechtigung ab, abonniert und registriert beim Server. */
export async function enablePush(): Promise<PushSubscription> {
  if (!pushSupported()) throw new Error("Dieser Browser unterstützt keine Push-Benachrichtigungen.");
  if (!pushConfigured()) throw new Error("Push ist nicht konfiguriert (VAPID-Key fehlt).");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Benachrichtigungen wurden nicht erlaubt.");
  const reg = await getRegistration();
  if (!reg) throw new Error("Service Worker konnte nicht gestartet werden.");
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    }));
  await syncSubscription(sub);
  return sub;
}

export async function sendTestPush(sub: PushSubscription, welcome = false): Promise<void> {
  await post("/api/push/test", { endpoint: sub.endpoint, welcome });
}

export async function disablePush(): Promise<void> {
  const sub = await getSubscription();
  if (!sub) return;
  await post("/api/push/subscribe", { endpoint: sub.endpoint }, "DELETE").catch(() => {});
  await sub.unsubscribe().catch(() => false);
}

/** Abmelden: Gerät bekommt danach keine Pushes mehr für diese Rolle. */
export async function logout(): Promise<void> {
  try {
    const sub = pushSupported() ? await getSubscription() : null;
    if (sub) await post("/api/push/subscribe", { endpoint: sub.endpoint }, "DELETE").catch(() => {});
  } catch {
    // ignore
  }
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
  window.location.reload();
}
