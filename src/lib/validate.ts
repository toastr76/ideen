import { randomUUID } from "node:crypto";
import { isISODate } from "./dates";
import { isStatus } from "./status";
import {
  MAX_COUNT,
  MAX_INTERVAL,
  MAX_MINUTES,
  RECURRENCE_END_TYPES,
  RECURRENCE_UNITS,
  isAssignee,
  isPriority,
  type Recurrence,
} from "./tasks";
import type { Subnote } from "./types";

const MAX_SUBNOTES = 300;
const MAX_SUBNOTE_LEN = 2000;

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export function parseSubnotes(v: unknown): Result<Subnote[]> {
  if (!Array.isArray(v)) return { ok: false, error: "subnotes muss ein Array sein" };
  if (v.length > MAX_SUBNOTES) return { ok: false, error: "Zu viele Unterpunkte" };
  const out: Subnote[] = [];
  for (const item of v) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const text = typeof r.text === "string" ? r.text.trim().slice(0, MAX_SUBNOTE_LEN) : "";
    if (!text) continue;
    out.push({
      id: typeof r.id === "string" && r.id.length > 0 && r.id.length <= 64 ? r.id : randomUUID(),
      text,
      done: r.done === true,
      created_at:
        typeof r.created_at === "string" && !Number.isNaN(Date.parse(r.created_at))
          ? r.created_at
          : new Date().toISOString(),
    });
  }
  return { ok: true, value: out };
}

/** Liest optionale Zusatzfelder; `undefined` = nicht gesetzt. */
export function parseExtras(body: Record<string, unknown>): Result<Record<string, unknown>> {
  const row: Record<string, unknown> = {};
  if ("subnotes" in body) {
    const r = parseSubnotes(body.subnotes);
    if (!r.ok) return r;
    row.subnotes = r.value;
  }
  if ("status" in body) {
    if (body.status !== null && !isStatus(body.status)) return { ok: false, error: "Ungültiger Status" };
    row.status = body.status;
  }
  if ("due_date" in body) {
    if (body.due_date !== null && !isISODate(body.due_date)) {
      return { ok: false, error: "Ungültiges Datum" };
    }
    row.due_date = body.due_date;
  }
  return { ok: true, value: row };
}

// ---------- Aufgaben ----------

export const MAX_TITLE_LEN = 2000;

export function parseRecurrence(v: unknown): Result<Recurrence | null> {
  if (v === null) return { ok: true, value: null };
  if (!v || typeof v !== "object" || Array.isArray(v)) return { ok: false, error: "Ungültige Wiederholung" };
  const r = v as Record<string, unknown>;
  const interval = r.interval;
  if (typeof interval !== "number" || !Number.isInteger(interval) || interval < 1 || interval > MAX_INTERVAL) {
    return { ok: false, error: "Ungültiges Intervall" };
  }
  if (!(RECURRENCE_UNITS as readonly unknown[]).includes(r.unit)) return { ok: false, error: "Ungültige Einheit" };
  const endType = r.end_type ?? "never";
  if (!(RECURRENCE_END_TYPES as readonly unknown[]).includes(endType)) {
    return { ok: false, error: "Ungültige Laufzeit" };
  }
  const out: Recurrence = {
    interval,
    unit: r.unit as Recurrence["unit"],
    end_type: endType as Recurrence["end_type"],
    end_date: null,
    remaining_count: null,
    rotate: r.rotate === true,
  };
  if (out.end_type === "date") {
    if (!isISODate(r.end_date)) return { ok: false, error: "Ungültiges Enddatum" };
    out.end_date = r.end_date;
  } else if (out.end_type === "count") {
    const c = r.remaining_count;
    if (typeof c !== "number" || !Number.isInteger(c) || c < 1 || c > MAX_COUNT) {
      return { ok: false, error: "Ungültige Anzahl" };
    }
    out.remaining_count = c;
  }
  return { ok: true, value: out };
}

/** Liest alle optionalen, vom Client änderbaren Aufgaben-Felder. */
export function parseTaskFields(body: Record<string, unknown>): Result<Record<string, unknown>> {
  const row: Record<string, unknown> = {};
  if ("title" in body) {
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (!title) return { ok: false, error: "Titel fehlt" };
    if (title.length > MAX_TITLE_LEN) return { ok: false, error: "Zu lang" };
    row.title = title;
  }
  if ("priority" in body) {
    if (!isPriority(body.priority)) return { ok: false, error: "Ungültige Wichtigkeit" };
    row.priority = body.priority;
  }
  if ("assigned_to" in body) {
    if (!isAssignee(body.assigned_to)) return { ok: false, error: "Ungültiger Empfänger" };
    row.assigned_to = body.assigned_to;
  }
  if ("subnotes" in body) {
    const r = parseSubnotes(body.subnotes);
    if (!r.ok) return r;
    row.subnotes = r.value;
  }
  if ("due_date" in body) {
    if (body.due_date !== null && !isISODate(body.due_date)) return { ok: false, error: "Ungültiges Datum" };
    row.due_date = body.due_date;
  }
  if ("is_done" in body) {
    if (typeof body.is_done !== "boolean") return { ok: false, error: "Ungültiger Status" };
    row.is_done = body.is_done;
  }
  if ("recurrence" in body) {
    const r = parseRecurrence(body.recurrence);
    if (!r.ok) return r;
    row.recurrence = r.value;
  }
  if ("estimated_minutes" in body) {
    const m = body.estimated_minutes;
    if (m !== null && (typeof m !== "number" || !Number.isInteger(m) || m < 1 || m > MAX_MINUTES)) {
      return { ok: false, error: "Ungültiger Zeitaufwand" };
    }
    row.estimated_minutes = m;
  }
  return { ok: true, value: row };
}
