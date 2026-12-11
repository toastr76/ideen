import { randomUUID } from "node:crypto";
import { isISODate } from "./dates";
import { isStatus } from "./status";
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
