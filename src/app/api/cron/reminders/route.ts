import { createHash, timingSafeEqual } from "node:crypto";
import { isPushConfigured, rolesFor, sendPushToRoles, type PushPayload } from "@/lib/push";
import { getServiceClient } from "@/lib/supabase-server";
import { PRIORITY_META, type Assignee, type Priority, type Role } from "@/lib/tasks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TZ = "Europe/Berlin";
const QUIET_FROM = 22; // 22:00
const QUIET_UNTIL = 8; // 08:00
const DUE_FROM_MINUTES = 8 * 60 + 30; // 08:30
/** Ab so vielen Aufgaben pro Person & Regel gibt es eine Sammel-Push statt Einzel-Pushes. */
const SUMMARY_THRESHOLD = 3;

interface Row {
  id: string;
  title: string;
  priority: Priority;
  assigned_to: Assignee;
  recurrence: unknown;
}

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  const bearer = header.startsWith("Bearer ") ? header.slice(7) : "";
  const query = new URL(request.url).searchParams.get("secret") ?? "";
  const eq = (a: string) =>
    a.length > 0 &&
    timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(secret).digest());
  return eq(bearer) || eq(query);
}

/** Datum & Uhrzeit in Berlin – unabhängig von der Server-Zeitzone. */
function berlinNow(): { date: string; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

const prioSuffix = (p: Priority) => (p === "high" ? ` · ${PRIORITY_META.high.label}` : "");

/** Gruppiert nach Zielrolle und verschickt Einzel- oder Sammel-Pushes. */
async function dispatch(
  rows: Row[],
  single: (r: Row) => PushPayload,
  summary: (rows: Row[]) => PushPayload,
): Promise<number> {
  const byRole = new Map<Role, Row[]>();
  for (const r of rows) for (const role of rolesFor(r.assigned_to)) byRole.set(role, [...(byRole.get(role) ?? []), r]);
  let sent = 0;
  await Promise.all(
    [...byRole].map(async ([role, list]) => {
      if (list.length > SUMMARY_THRESHOLD) {
        sent += await sendPushToRoles([role], summary(list));
      } else {
        const counts = await Promise.all(list.map((r) => sendPushToRoles([role], single(r))));
        sent += counts.reduce((a, b) => a + b, 0);
      }
    }),
  );
  return sent;
}

const listBody = (rows: Row[]) => {
  const titles = rows.slice(0, 3).map((r) => `• ${r.title}`);
  if (rows.length > 3) titles.push(`… und ${rows.length - 3} weitere`);
  return titles.join("\n");
};

export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) {
    return Response.json({ error: "CRON_SECRET ist nicht konfiguriert." }, { status: 503 });
  }
  if (!authorized(request)) return Response.json({ error: "Nicht autorisiert" }, { status: 401 });

  const { date: today, minutes } = berlinNow();
  const hour = Math.floor(minutes / 60);
  const base = { today, time: `${String(hour).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}` };

  if (hour >= QUIET_FROM || hour < QUIET_UNTIL) {
    return Response.json({ ...base, skipped: "Ruhezeit (22–8 Uhr)", reminders3h: 0, dueToday: 0 });
  }
  if (!isPushConfigured()) {
    return Response.json({ ...base, skipped: "Push nicht konfiguriert", reminders3h: 0, dueToday: 0 });
  }

  const db = getServiceClient();
  const nowIso = new Date().toISOString();
  const result = { reminders3h: 0, dueToday: 0, pushes3h: 0, pushesDue: 0 };
  const fields = "id, title, priority, assigned_to, recurrence";

  // ---------- Regel B: heute fällig / überfällig (ab 08:30) ----------
  // Läuft zuerst: Eine Aufgabe soll nicht am selben Tag doppelt (B + A) erinnern.
  if (minutes >= DUE_FROM_MINUTES) {
    const { data, error } = await db
      .from("tasks")
      .select("id")
      .eq("is_done", false)
      .not("due_date", "is", null)
      .lte("due_date", today)
      .or(`due_notified_date.is.null,due_notified_date.lt.${today}`)
      .limit(500);
    if (error) return Response.json({ error: error.message }, { status: 500 });

    if (data && data.length > 0) {
      // Erst „beanspruchen“, dann senden → parallele Cron-Läufe schicken nichts doppelt.
      const claimed = await db
        .from("tasks")
        .update({ due_notified_date: today })
        .in("id", data.map((r) => r.id))
        .eq("is_done", false)
        .or(`due_notified_date.is.null,due_notified_date.lt.${today}`)
        .select(fields);
      if (claimed.error) return Response.json({ error: claimed.error.message }, { status: 500 });
      const rows = (claimed.data ?? []) as Row[];
      if (rows.length > 0) {
        // Diese Aufgaben brauchen keine zusätzliche 3h-Erinnerung mehr.
        await db.from("tasks").update({ reminder_3h_sent_at: nowIso }).in("id", rows.map((r) => r.id)).is("reminder_3h_sent_at", null);
        result.dueToday = rows.length;
        result.pushesDue = await dispatch(
          rows,
          (r) => ({
            title: r.recurrence ? `↻ Heute dran: ${r.title}` : `📅 Heute fällig: ${r.title}`,
            body: `${PRIORITY_META[r.priority].label}${r.recurrence ? " · wiederkehrend" : ""}`,
            tag: `due-${r.id}`,
            url: "/",
          }),
          (list) => ({ title: `📅 Heute dran: ${list.length} Aufgaben`, body: listBody(list), tag: "due-summary", url: "/" }),
        );
      }
    }
  }

  // ---------- Regel A: 3 Stunden nach Erstellung noch offen ----------
  {
    const cutoff = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
    const { data, error } = await db
      .from("tasks")
      .select("id")
      .eq("is_done", false)
      .is("reminder_3h_sent_at", null)
      .lte("created_at", cutoff)
      .or(`due_date.is.null,due_date.lte.${today}`)
      .limit(500);
    if (error) return Response.json({ error: error.message }, { status: 500 });

    if (data && data.length > 0) {
      const claimed = await db
        .from("tasks")
        .update({ reminder_3h_sent_at: nowIso })
        .in("id", data.map((r) => r.id))
        .eq("is_done", false)
        .is("reminder_3h_sent_at", null)
        .select(fields);
      if (claimed.error) return Response.json({ error: claimed.error.message }, { status: 500 });
      const rows = (claimed.data ?? []) as Row[];
      if (rows.length > 0) {
        // Heute/überfällige Aufgaben gelten damit für heute als erinnert (keine zweite Push durch Regel B).
        await db
          .from("tasks")
          .update({ due_notified_date: today })
          .in("id", rows.map((r) => r.id))
          .not("due_date", "is", null)
          .lte("due_date", today)
          .or(`due_notified_date.is.null,due_notified_date.lt.${today}`);
      }
      result.reminders3h = rows.length;
      result.pushes3h = await dispatch(
        rows,
        (r) => ({ title: "⏰ Noch offen", body: r.title + prioSuffix(r.priority), tag: `remind-${r.id}`, url: "/" }),
        (list) => ({ title: `⏰ ${list.length} Aufgaben noch offen`, body: listBody(list), tag: "remind-summary", url: "/" }),
      );
    }
  }

  return Response.json({ ...base, ...result });
}
