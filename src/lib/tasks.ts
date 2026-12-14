export const ROLES = ["owner", "partner"] as const;
export type Role = (typeof ROLES)[number];

export const PRIORITIES = ["low", "normal", "high"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const ASSIGNEES = ["owner", "partner", "both"] as const;
export type Assignee = (typeof ASSIGNEES)[number];

/** Apple Dark-Mode Systemfarben. */
export const PRIORITY_META: Record<Priority, { label: string; color: string; rank: number }> = {
  high: { label: "Dringend", color: "#FF453A", rank: 0 },
  normal: { label: "Normal", color: "#FF9F0A", rank: 1 },
  low: { label: "Locker", color: "#0A84FF", rank: 2 },
};

/** Anzeige-Reihenfolge in Wahlleisten: Locker → Normal → Dringend. */
export const PRIORITY_ORDER: Priority[] = ["low", "normal", "high"];

export const isRole = (v: unknown): v is Role => v === "owner" || v === "partner";
export const isPriority = (v: unknown): v is Priority =>
  typeof v === "string" && (PRIORITIES as readonly string[]).includes(v);
export const isAssignee = (v: unknown): v is Assignee =>
  typeof v === "string" && (ASSIGNEES as readonly string[]).includes(v);

export const otherRole = (r: Role): Role => (r === "owner" ? "partner" : "owner");

export interface Names {
  ownerName: string;
  partnerName: string;
}

export const nameOf = (r: Role, names: Names) => (r === "owner" ? names.ownerName : names.partnerName);

/** Betrifft eine Aufgabe diese Person (direkt oder „Beide“)? */
export const isFor = (assignee: Assignee, r: Role) => assignee === r || assignee === "both";

// ---------- Wiederholung ----------

export const RECURRENCE_UNITS = ["day", "week", "month"] as const;
export type RecurrenceUnit = (typeof RECURRENCE_UNITS)[number];
export const RECURRENCE_END_TYPES = ["never", "date", "count"] as const;
export type RecurrenceEndType = (typeof RECURRENCE_END_TYPES)[number];

export interface Recurrence {
  interval: number;
  unit: RecurrenceUnit;
  end_type: RecurrenceEndType;
  /** YYYY-MM-DD, nur bei end_type = 'date' */
  end_date?: string | null;
  /** Verbleibende Runden inkl. der aktuellen, nur bei end_type = 'count' */
  remaining_count?: number | null;
  /** Nach Erledigung Empfänger tauschen (owner ⇄ partner) */
  rotate?: boolean;
}

export const MAX_INTERVAL = 365;
export const MAX_COUNT = 999;
export const MAX_MINUTES = 24 * 60;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Addiert Tage/Wochen/Monate auf ein YYYY-MM-DD-Datum – rein kalendarisch, ohne Zeitzonen. */
export function addInterval(iso: string, interval: number, unit: RecurrenceUnit): string {
  const m = DATE_RE.exec(iso);
  if (!m) throw new Error(`Ungültiges Datum: ${iso}`);
  let y = +m[1];
  let mo = +m[2] - 1;
  let d = +m[3];
  if (unit === "month") {
    mo += interval;
    y += Math.floor(mo / 12);
    mo = ((mo % 12) + 12) % 12;
    // 31. Jan + 1 Monat → 28./29. Feb (Monatsende statt Überlauf)
    const last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
    d = Math.min(d, last);
    const dt = new Date(Date.UTC(y, mo, d));
    return dt.toISOString().slice(0, 10);
  }
  const days = unit === "week" ? interval * 7 : interval;
  const dt = new Date(Date.UTC(y, mo, d + days));
  return dt.toISOString().slice(0, 10);
}

const UNIT_LABEL: Record<RecurrenceUnit, [string, string]> = {
  day: ["Tag", "Tage"],
  week: ["Woche", "Wochen"],
  month: ["Monat", "Monate"],
};

export function unitLabel(unit: RecurrenceUnit, n: number): string {
  return UNIT_LABEL[unit][n === 1 ? 0 : 1];
}

/** Kurzlabel: „Täglich“, „Wöchentlich“, „Alle 2 Wo.“, „Monatlich“, „Alle 3 Tage“ … */
export function recurrenceLabel(r: Pick<Recurrence, "interval" | "unit">): string {
  if (r.interval === 1) return r.unit === "day" ? "Täglich" : r.unit === "week" ? "Wöchentlich" : "Monatlich";
  if (r.unit === "week") return `Alle ${r.interval} Wo.`;
  if (r.unit === "month") return `Alle ${r.interval} Mon.`;
  return `Alle ${r.interval} Tage`;
}

export function formatMinutes(min: number): string {
  if (min < 60) return `${min} Min.`;
  const h = Math.floor(min / 60);
  const rest = min % 60;
  return rest === 0 ? `${h} Std.` : `${h} Std. ${rest} Min.`;
}

/** Empfänger der nächsten Runde. */
export function nextAssignee(a: Assignee, rotate: boolean | undefined): Assignee {
  if (!rotate || a === "both") return a;
  return a === "owner" ? "partner" : "owner";
}

/**
 * Nächste Runde einer wiederkehrenden Aufgabe – oder `null`, wenn die Laufzeit endet.
 * `today` = YYYY-MM-DD (Basis, falls keine Fälligkeit gesetzt ist).
 */
export function nextOccurrence(
  r: Recurrence,
  dueDate: string | null,
  today: string,
): { due_date: string; recurrence: Recurrence } | null {
  const due = addInterval(dueDate ?? today, r.interval, r.unit);
  if (r.end_type === "date") {
    if (!r.end_date || due > r.end_date) return null;
    return { due_date: due, recurrence: r };
  }
  if (r.end_type === "count") {
    const remaining = r.remaining_count ?? 1;
    if (remaining <= 1) return null;
    return { due_date: due, recurrence: { ...r, remaining_count: remaining - 1 } };
  }
  return { due_date: due, recurrence: r };
}
