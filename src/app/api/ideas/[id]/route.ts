import { requireSession } from "@/lib/auth";
import { getServiceClient } from "@/lib/supabase-server";
import { extractTags } from "@/lib/tags";
import { parseExtras } from "@/lib/validate";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function PATCH(request: Request, { params }: Ctx) {
  // Ideen sind privat: nur der Owner hat Zugriff (Partnerin → 403).
  const auth = await requireSession("owner");
  if (auth.error) return auth.error;
  const { id } = await params;
  if (!UUID_RE.test(id)) return Response.json({ error: "Ungültige ID" }, { status: 400 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
  } catch {
    return Response.json({ error: "Ungültige Anfrage" }, { status: 400 });
  }

  const patch: Record<string, unknown> = {};
  if (typeof body.content === "string") {
    const content = body.content.trim();
    if (!content) return Response.json({ error: "Inhalt fehlt" }, { status: 400 });
    patch.content = content;
    patch.tags = extractTags(content);
  }
  if (typeof body.is_pinned === "boolean") patch.is_pinned = body.is_pinned;
  if (typeof body.is_archived === "boolean") patch.is_archived = body.is_archived;
  const extras = parseExtras(body);
  if (!extras.ok) return Response.json({ error: extras.error }, { status: 400 });
  Object.assign(patch, extras.value);
  if (Object.keys(patch).length === 0) {
    return Response.json({ error: "Keine Änderungen" }, { status: 400 });
  }

  const { data, error } = await getServiceClient()
    .from("ideas")
    .update(patch)
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (!data) return Response.json({ error: "Nicht gefunden" }, { status: 404 });
  return Response.json({ idea: data });
}

export async function DELETE(_request: Request, { params }: Ctx) {
  // Ideen sind privat: nur der Owner hat Zugriff (Partnerin → 403).
  const auth = await requireSession("owner");
  if (auth.error) return auth.error;
  const { id } = await params;
  if (!UUID_RE.test(id)) return Response.json({ error: "Ungültige ID" }, { status: 400 });

  const { error } = await getServiceClient().from("ideas").delete().eq("id", id);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}
