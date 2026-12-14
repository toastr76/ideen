import { requireSession } from "@/lib/auth";
import { getServiceClient } from "@/lib/supabase-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX = 2048;
const isStr = (v: unknown, max = MAX): v is string => typeof v === "string" && v.length > 0 && v.length <= max;

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body = await request.json();
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Speichert/aktualisiert die Subscription dieses Geräts für die eingeloggte Rolle. */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const body = await readJson(request);
  const keys = (body?.keys ?? null) as Record<string, unknown> | null;
  const endpoint = body?.endpoint;
  if (!isStr(endpoint) || !endpoint.startsWith("https://") || !keys || !isStr(keys.p256dh, 256) || !isStr(keys.auth, 256)) {
    return Response.json({ error: "Ungültige Subscription" }, { status: 400 });
  }
  const ua = request.headers.get("user-agent")?.slice(0, 400) ?? null;
  const { error } = await getServiceClient()
    .from("push_subscriptions")
    .upsert(
      { role: auth.session.role, endpoint, p256dh: keys.p256dh, auth: keys.auth, user_agent: ua },
      { onConflict: "endpoint" },
    );
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}

export async function DELETE(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const body = await readJson(request);
  if (!isStr(body?.endpoint)) return Response.json({ error: "Endpoint fehlt" }, { status: 400 });
  const { error } = await getServiceClient().from("push_subscriptions").delete().eq("endpoint", body.endpoint);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}
