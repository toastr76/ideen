import { requireSession } from "@/lib/auth";
import { getServiceClient } from "@/lib/supabase-server";
import { extractTags } from "@/lib/tags";
import { parseExtras } from "@/lib/validate";

export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_LEN = 20000;

export async function GET() {
  // Ideen sind privat: nur der Owner hat Zugriff (Partnerin → 403).
  const auth = await requireSession("owner");
  if (auth.error) return auth.error;
  const { data, error } = await getServiceClient()
    .from("ideas")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(2000);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ideas: data }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  // Ideen sind privat: nur der Owner hat Zugriff (Partnerin → 403).
  const auth = await requireSession("owner");
  if (auth.error) return auth.error;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
  } catch {
    return Response.json({ error: "Ungültige Anfrage" }, { status: 400 });
  }

  const content = typeof body.content === "string" ? body.content.trim() : "";
  if (!content) return Response.json({ error: "Inhalt fehlt" }, { status: 400 });
  if (content.length > MAX_LEN) return Response.json({ error: "Zu lang" }, { status: 413 });

  const row: Record<string, unknown> = { content, tags: extractTags(content) };
  if (typeof body.id === "string" && UUID_RE.test(body.id)) row.id = body.id;
  if (typeof body.created_at === "string" && !Number.isNaN(Date.parse(body.created_at))) {
    row.created_at = body.created_at;
  }
  if (typeof body.is_pinned === "boolean") row.is_pinned = body.is_pinned;
  if (typeof body.is_archived === "boolean") row.is_archived = body.is_archived;
  const extras = parseExtras(body);
  if (!extras.ok) return Response.json({ error: extras.error }, { status: 400 });
  Object.assign(row, extras.value);

  // Idempotent: Offline-Queue darf dieselbe Idee mehrfach senden.
  // Bereits vorhandene Ideen werden nicht überschrieben.
  const db = getServiceClient();
  const { data, error } = await db
    .from("ideas")
    .upsert(row, { onConflict: "id", ignoreDuplicates: true })
    .select("*")
    .maybeSingle();
  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (data) return Response.json({ idea: data }, { status: 201 });

  const existing = await db.from("ideas").select("*").eq("id", row.id as string).maybeSingle();
  if (existing.error || !existing.data) {
    return Response.json({ error: existing.error?.message ?? "Speichern fehlgeschlagen" }, { status: 500 });
  }
  return Response.json({ idea: existing.data }, { status: 200 });
}
