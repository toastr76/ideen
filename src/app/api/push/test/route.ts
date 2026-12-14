import { requireSession } from "@/lib/auth";
import { isPushConfigured, sendPushToEndpoint } from "@/lib/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Schickt eine Test-Push an das eigene Gerät (per Endpoint). */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  if (!isPushConfigured()) return Response.json({ error: "Push ist nicht konfiguriert (VAPID-Keys fehlen)." }, { status: 501 });

  let endpoint: unknown;
  let welcome = false;
  try {
    const body = (await request.json()) as { endpoint?: unknown; welcome?: unknown };
    endpoint = body.endpoint;
    welcome = body.welcome === true;
  } catch {
    // ignore
  }
  if (typeof endpoint !== "string" || !endpoint) return Response.json({ error: "Endpoint fehlt" }, { status: 400 });

  const sent = await sendPushToEndpoint(endpoint, {
    title: welcome ? "Spark" : "🔔 Test-Push",
    body: welcome ? "Push-Benachrichtigungen sind aktiv!" : "Alles klappt – Benachrichtigungen kommen an.",
    tag: "spark-test",
    url: "/",
  });
  if (sent === 0) return Response.json({ error: "Gerät nicht registriert – bitte neu aktivieren." }, { status: 404 });
  return Response.json({ ok: true });
}
