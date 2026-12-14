import { requireSession } from "@/lib/auth";
import { isISODate } from "@/lib/dates";
import { getServiceClient } from "@/lib/supabase-server";
import { nextAssignee, nextOccurrence, type Recurrence } from "@/lib/tasks";
import type { Subnote, Task } from "@/lib/types";
import { parseTaskFields } from "@/lib/validate";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Fallback, falls der Client kein lokales Datum mitschickt (Server läuft meist in UTC). */
function serverToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: process.env.APP_TIMEZONE || "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export async function PATCH(request: Request, { params }: Ctx) {
  const auth = await requireSession();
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

  const fields = parseTaskFields(body);
  if (!fields.ok) return Response.json({ error: fields.error }, { status: 400 });
  const patch = fields.value;

  // Rückgängig nach Abhaken: Folge-Runde darf später erneut entstehen.
  if (body.recurrence_spawned === false && patch.is_done === false) patch.recurrence_spawned = false;

  if (Object.keys(patch).length === 0) {
    return Response.json({ error: "Keine Änderungen" }, { status: 400 });
  }
  if (patch.is_done === true) patch.done_at = new Date().toISOString();
  else if (patch.is_done === false) patch.done_at = null;

  const db = getServiceClient();

  // ---------- Abhaken einer wiederkehrenden Aufgabe ----------
  if (patch.is_done === true) {
    const cur = await db.from("tasks").select("*").eq("id", id).maybeSingle();
    if (cur.error) return Response.json({ error: cur.error.message }, { status: 500 });
    if (!cur.data) return Response.json({ error: "Nicht gefunden" }, { status: 404 });
    const current = cur.data as Task;
    const merged = { ...current, ...patch } as Task;

    if (!current.is_done && merged.recurrence && !current.recurrence_spawned) {
      // Bedingtes Update = Sperre: Haken zwei Geräte gleichzeitig ab, gewinnt genau eins.
      const claimed = await db
        .from("tasks")
        .update({ ...patch, recurrence_spawned: true })
        .eq("id", id)
        .eq("is_done", false)
        .eq("recurrence_spawned", false)
        .select("*")
        .maybeSingle();
      if (claimed.error) return Response.json({ error: claimed.error.message }, { status: 500 });

      if (claimed.data) {
        const task = claimed.data as Task;
        const today = isISODate(body.today) ? body.today : serverToday();
        const next = nextOccurrence(merged.recurrence as Recurrence, merged.due_date, today);
        let spawnedTask: Task | null = null;
        if (next) {
          const ins = await db
            .from("tasks")
            .insert({
              title: merged.title,
              priority: merged.priority,
              created_by: merged.created_by,
              assigned_to: nextAssignee(merged.assigned_to, merged.recurrence?.rotate),
              estimated_minutes: merged.estimated_minutes,
              recurrence: next.recurrence,
              due_date: next.due_date,
              subnotes: (merged.subnotes ?? []).map((s: Subnote) => ({ ...s, done: false })),
              is_done: false,
              recurrence_spawned: false,
            })
            .select("*")
            .single();
          if (ins.error) {
            // Zurückrollen → erneutes Abhaken legt die Runde dann sauber an.
            await db
              .from("tasks")
              .update({ is_done: false, done_at: null, recurrence_spawned: false })
              .eq("id", id);
            return Response.json({ error: `Nächste Runde: ${ins.error.message}` }, { status: 500 });
          }
          spawnedTask = ins.data as Task;
        }
        return Response.json({ task, spawnedTask });
      }
      // Sonst: anderes Gerät war schneller → normales Update unten.
    }
  }

  const { data, error } = await db.from("tasks").update(patch).eq("id", id).select("*").maybeSingle();
  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (!data) return Response.json({ error: "Nicht gefunden" }, { status: 404 });
  return Response.json({ task: data, spawnedTask: null });
}

export async function DELETE(_request: Request, { params }: Ctx) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { id } = await params;
  if (!UUID_RE.test(id)) return Response.json({ error: "Ungültige ID" }, { status: 400 });

  const { error } = await getServiceClient().from("tasks").delete().eq("id", id);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}
