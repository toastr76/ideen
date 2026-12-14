import { after } from "next/server";
import { requireSession } from "@/lib/auth";
import { getNamesFor } from "@/lib/names";
import { sendPushToRoles } from "@/lib/push";
import { getServiceClient } from "@/lib/supabase-server";
import { PRIORITY_META, nameOf, otherRole, type Assignee, type Priority, type Role } from "@/lib/tasks";
import { parseTaskFields } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PUSH_TITLE: Record<Priority, (from: string) => string> = {
  high: (from) => `🔴 ${PRIORITY_META.high.label} von ${from}`,
  normal: (from) => `🟠 Aufgabe von ${from}`,
  low: (from) => `🔵 ${PRIORITY_META.low.label} von ${from}`,
};

/** Sofort-Push an die andere Person, wenn sie (mit) zuständig ist. */
function notifyNewTask(task: { id: string; title: string; priority: Priority; assigned_to: Assignee; is_done: boolean }, by: Role) {
  const target = otherRole(by);
  if (task.is_done || (task.assigned_to !== target && task.assigned_to !== "both")) return;
  after(async () => {
    // Absender so benennen, wie die Empfängerin/der Empfänger ihn selbst genannt hat.
    const { names } = await getNamesFor(target);
    await sendPushToRoles([target], {
      title: PUSH_TITLE[task.priority](nameOf(by, names)),
      body: task.title,
      tag: `task-${task.id}`,
      url: "/",
    });
  });
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET() {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { data, error } = await getServiceClient()
    .from("tasks")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(2000);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ tasks: data }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
  } catch {
    return Response.json({ error: "Ungültige Anfrage" }, { status: 400 });
  }

  if (!("title" in body)) return Response.json({ error: "Titel fehlt" }, { status: 400 });
  const fields = parseTaskFields(body);
  if (!fields.ok) return Response.json({ error: fields.error }, { status: 400 });

  // created_by kommt immer aus der Session – nie vom Client.
  const row: Record<string, unknown> = {
    priority: "normal",
    assigned_to: auth.session.role === "owner" ? "partner" : "owner",
    ...fields.value,
    created_by: auth.session.role,
  };
  if (row.is_done === true) row.done_at = new Date().toISOString();
  if (typeof body.id === "string" && UUID_RE.test(body.id)) row.id = body.id;
  if (typeof body.created_at === "string" && !Number.isNaN(Date.parse(body.created_at))) {
    row.created_at = body.created_at;
  }

  // Idempotent: Offline-Queue darf dieselbe Aufgabe mehrfach senden.
  const db = getServiceClient();
  const { data, error } = await db
    .from("tasks")
    .upsert(row, { onConflict: "id", ignoreDuplicates: true })
    .select("*")
    .maybeSingle();
  if (error) return Response.json({ error: error.message }, { status: 500 });
  if (data) {
    // Nur bei wirklich neu angelegten Aufgaben (nicht bei Wiederholungen aus der Offline-Queue).
    notifyNewTask(data, auth.session.role);
    return Response.json({ task: data }, { status: 201 });
  }

  const existing = await db.from("tasks").select("*").eq("id", row.id as string).maybeSingle();
  if (existing.error || !existing.data) {
    return Response.json({ error: existing.error?.message ?? "Speichern fehlgeschlagen" }, { status: 500 });
  }
  return Response.json({ task: existing.data }, { status: 200 });
}
