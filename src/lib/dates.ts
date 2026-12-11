const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isISODate(v: unknown): v is string {
  if (typeof v !== "string") return false;
  const m = DATE_RE.exec(v);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

/** Lokales Datum (nicht UTC!) als YYYY-MM-DD. */
export function toISODate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDaysISO(iso: string, days: number): string {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

/** Nächster Montag (wie „Nächste Woche“ in Apple Erinnerungen). */
export function nextWeekISO(today: string): string {
  const dow = parseISODate(today).getDay(); // 0 = So
  return addDaysISO(today, ((8 - dow) % 7) || 7);
}

export type DueState = "overdue" | "today" | "future";

export function dueState(due: string, today: string): DueState {
  if (due < today) return "overdue";
  if (due === today) return "today";
  return "future";
}

const short = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "short" });
const shortYear = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "short", year: "numeric" });
const weekday = new Intl.DateTimeFormat("de-DE", { weekday: "short" });
const numeric = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });

export function formatShortDate(iso: string, today: string): string {
  const d = parseISODate(iso);
  return iso.slice(0, 4) === today.slice(0, 4) ? short.format(d) : shortYear.format(d);
}

export function formatWeekday(iso: string): string {
  return weekday.format(parseISODate(iso));
}

export function formatNumericDate(iso: string): string {
  return numeric.format(parseISODate(iso));
}

export function formatDue(due: string, today: string): { label: string; state: DueState } {
  const state = dueState(due, today);
  if (state === "today") return { label: "Heute", state };
  if (state === "overdue") return { label: `Überfällig · ${formatShortDate(due, today)}`, state };
  if (due === addDaysISO(today, 1)) return { label: "Morgen", state };
  return { label: formatShortDate(due, today), state };
}
