"use client";

import { useState, type ReactNode } from "react";
import { ArrowLeftRight, Check, Repeat, Timer, Users, User, UserRound, X } from "lucide-react";
import {
  MAX_COUNT,
  MAX_INTERVAL,
  MAX_MINUTES,
  PRIORITY_META,
  PRIORITY_ORDER,
  addInterval,
  formatMinutes,
  nameOf,
  otherRole,
  recurrenceLabel,
  type Assignee,
  type Names,
  type Priority,
  type Recurrence,
  type RecurrenceEndType,
  type RecurrenceUnit,
  type Role,
} from "@/lib/tasks";
import { formatNumericDate, formatShortDate } from "@/lib/dates";
import { MenuItem } from "./Popover";

// ---------- Farben (statische Klassen, damit Tailwind sie findet) ----------

export const PRIORITY_STYLE: Record<Priority, { dot: string; pill: string; active: string }> = {
  high: {
    dot: "bg-[#FF453A]",
    pill: "bg-[#FF453A]/12 text-[#FF6961] ring-[#FF453A]/25",
    active: "bg-[#FF453A]/15 text-[#FF6961] ring-1 ring-inset ring-[#FF453A]/40",
  },
  normal: {
    dot: "bg-[#FF9F0A]",
    pill: "bg-[#FF9F0A]/12 text-[#FFB340] ring-[#FF9F0A]/25",
    active: "bg-[#FF9F0A]/15 text-[#FFB340] ring-1 ring-inset ring-[#FF9F0A]/40",
  },
  low: {
    dot: "bg-[#0A84FF]",
    pill: "bg-[#0A84FF]/12 text-[#409CFF] ring-[#0A84FF]/25",
    active: "bg-[#0A84FF]/15 text-[#409CFF] ring-1 ring-inset ring-[#0A84FF]/40",
  },
};

export function PriorityDot({ priority, className = "size-2" }: { priority: Priority; className?: string }) {
  return <span aria-hidden className={`inline-block shrink-0 rounded-full ${PRIORITY_STYLE[priority].dot} ${className}`} />;
}

/** Kleine, dezente Meta-Pill auf Karten. */
export const META_PILL =
  "inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2 text-[11px] font-medium ring-1 ring-inset transition hover:brightness-125";
export const NEUTRAL_PILL = "bg-zinc-800/60 text-zinc-400 ring-zinc-700/60";

// ---------- Segmented Control ----------

export interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
  activeClass?: string;
  title?: string;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  className = "",
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`flex rounded-xl border border-zinc-800/70 bg-card p-0.5 ${className}`}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={`flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 truncate rounded-[10px] px-2.5 text-[13px] transition md:h-8 ${
              active
                ? (o.activeClass ?? "bg-zinc-800 text-zinc-100 shadow-sm shadow-black/40")
                : "text-zinc-500 hover:text-zinc-200"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// ---------- Wichtigkeit & Empfänger (Karten-Popover) ----------

export function PriorityPickerContent({ value, onChange }: { value: Priority; onChange: (p: Priority) => void }) {
  return (
    <div className="w-44">
      {[...PRIORITY_ORDER].reverse().map((p) => (
        <MenuItem
          key={p}
          icon={<PriorityDot priority={p} className="size-2.5" />}
          onClick={() => onChange(p)}
          hint={p === value ? <Check className="size-3.5" /> : undefined}
        >
          {PRIORITY_META[p].label}
        </MenuItem>
      ))}
    </div>
  );
}

/** Empfänger-Labels relativ zur betrachtenden Person. */
export function assigneeOptions(viewer: Role, names: Names): Array<{ value: Assignee; label: string; icon: ReactNode }> {
  const other = otherRole(viewer);
  return [
    { value: other, label: nameOf(other, names), icon: <UserRound className="size-4" /> },
    { value: viewer, label: "Für mich", icon: <User className="size-4" /> },
    { value: "both", label: "Beide", icon: <Users className="size-4" /> },
  ];
}

export function AssigneePickerContent({
  value,
  viewer,
  names,
  onChange,
}: {
  value: Assignee;
  viewer: Role;
  names: Names;
  onChange: (a: Assignee) => void;
}) {
  return (
    <div className="w-48">
      {assigneeOptions(viewer, names).map((o) => (
        <MenuItem
          key={o.value}
          icon={o.icon}
          onClick={() => onChange(o.value)}
          hint={o.value === value ? <Check className="size-3.5" /> : undefined}
        >
          {o.label}
        </MenuItem>
      ))}
    </div>
  );
}

// ---------- Wiederholung ----------

const PRESETS: Array<{ label: string; interval: number; unit: RecurrenceUnit } | null> = [
  null,
  { label: "Täglich", interval: 1, unit: "day" },
  { label: "Wöchentlich", interval: 1, unit: "week" },
  { label: "Alle 2 Wo.", interval: 2, unit: "week" },
  { label: "Monatlich", interval: 1, unit: "month" },
];

const chip = (active: boolean) =>
  `flex h-8 items-center rounded-full px-3 text-xs transition md:h-7 ${
    active
      ? "bg-zinc-100 text-zinc-900"
      : "border border-zinc-800 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
  }`;

const sectionTitle = "px-1 pb-1.5 text-[10px] font-medium uppercase tracking-[0.08em] text-zinc-600";
const numInput =
  "h-9 w-14 rounded-lg border border-zinc-800 bg-zinc-950 px-2 text-center text-sm tabular-nums text-zinc-200 outline-none focus:border-zinc-600 md:h-8";

function clampInt(raw: string, min: number, max: number): number | null {
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, n));
}

export function RecurrencePickerContent({
  value,
  today,
  assignee,
  onChange,
}: {
  value: Recurrence | null;
  today: string;
  assignee: Assignee;
  onChange: (r: Recurrence | null) => void;
}) {
  // Freie Eingabefelder dürfen kurz leer sein, ohne sofort zu speichern.
  const [intervalText, setIntervalText] = useState(String(value?.interval ?? 3));
  const [countText, setCountText] = useState(String(value?.remaining_count ?? 4));
  const [unit, setUnit] = useState<RecurrenceUnit>(value?.unit ?? "day");

  const base: Recurrence = value ?? { interval: 1, unit: "week", end_type: "never", rotate: false };

  function setFrequency(interval: number, u: RecurrenceUnit) {
    setIntervalText(String(interval));
    setUnit(u);
    onChange({ ...base, interval, unit: u });
  }

  function setEnd(end_type: RecurrenceEndType) {
    if (!value) return;
    if (end_type === "date") {
      onChange({
        ...value,
        end_type,
        remaining_count: null,
        end_date: value.end_date ?? (today ? addInterval(today, 1, "month") : null),
      });
    } else if (end_type === "count") {
      const c = clampInt(countText, 1, MAX_COUNT) ?? 4;
      onChange({ ...value, end_type, end_date: null, remaining_count: c });
    } else {
      onChange({ ...value, end_type, end_date: null, remaining_count: null });
    }
  }

  const presetActive = (p: (typeof PRESETS)[number]) =>
    p === null ? value === null : value !== null && value.interval === p.interval && value.unit === p.unit;
  const isCustom = value !== null && !PRESETS.some((p) => p && presetActive(p));
  const n = clampInt(intervalText, 1, MAX_INTERVAL) ?? 1;

  return (
    <div className="w-[17.5rem] space-y-3 p-1">
      <div>
        <div className={sectionTitle}>Wie oft</div>
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p?.label ?? "none"}
              type="button"
              onClick={() => (p ? setFrequency(p.interval, p.unit) : onChange(null))}
              className={chip(presetActive(p))}
            >
              {p?.label ?? "Keine"}
            </button>
          ))}
        </div>
        <div className={`mt-2 flex items-center gap-1.5 rounded-lg px-1 text-sm ${isCustom ? "text-zinc-200" : "text-zinc-500"}`}>
          <span>Alle</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_INTERVAL}
            value={intervalText}
            onChange={(e) => {
              setIntervalText(e.target.value);
              const v = clampInt(e.target.value, 1, MAX_INTERVAL);
              if (v !== null) onChange({ ...base, interval: v, unit });
            }}
            aria-label="Intervall"
            className={numInput}
          />
          <select
            value={unit}
            onChange={(e) => {
              const u = e.target.value as RecurrenceUnit;
              setUnit(u);
              onChange({ ...base, interval: n, unit: u });
            }}
            aria-label="Einheit"
            className="h-9 flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2 text-sm text-zinc-200 outline-none focus:border-zinc-600 md:h-8"
          >
            <option value="day">{n === 1 ? "Tag" : "Tage"}</option>
            <option value="week">{n === 1 ? "Woche" : "Wochen"}</option>
            <option value="month">{n === 1 ? "Monat" : "Monate"}</option>
          </select>
        </div>
      </div>

      {value && (
        <>
          <div>
            <div className={sectionTitle}>Wie lange</div>
            <Segmented<RecurrenceEndType>
              label="Laufzeit"
              value={value.end_type}
              onChange={setEnd}
              options={[
                { value: "never", label: "Dauerhaft" },
                { value: "date", label: "Bis Datum" },
                { value: "count", label: "Anzahl" },
              ]}
            />
            {value.end_type === "date" && (
              <input
                type="date"
                value={value.end_date ?? ""}
                min={today || undefined}
                onChange={(e) => e.target.value && onChange({ ...value, end_date: e.target.value })}
                aria-label="Enddatum"
                className="mt-2 h-10 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 text-sm text-zinc-200 outline-none focus:border-zinc-600 md:h-8"
              />
            )}
            {value.end_type === "count" && (
              <label className="mt-2 flex items-center gap-2 px-1 text-sm text-zinc-400">
                Noch
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={MAX_COUNT}
                  value={countText}
                  onChange={(e) => {
                    setCountText(e.target.value);
                    const c = clampInt(e.target.value, 1, MAX_COUNT);
                    if (c !== null) onChange({ ...value, remaining_count: c });
                  }}
                  aria-label="Anzahl Runden"
                  className={numInput}
                />
                × (inkl. dieser)
              </label>
            )}
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={value.rotate === true}
            onClick={() => onChange({ ...value, rotate: !value.rotate })}
            className="flex w-full items-center gap-2.5 rounded-lg px-1.5 py-1.5 text-left text-sm text-zinc-300 transition hover:bg-zinc-800/60"
          >
            <ArrowLeftRight className="size-4 shrink-0 text-zinc-500" />
            <span className="min-w-0 flex-1 leading-tight">
              Nach Erledigung automatisch wechseln
              {assignee === "both" && value.rotate && (
                <span className="block text-[11px] text-zinc-600">Bei „Beide“ ohne Wirkung</span>
              )}
            </span>
            <span
              aria-hidden
              className={`relative h-[22px] w-9 shrink-0 rounded-full transition ${value.rotate ? "bg-[#30D158]" : "bg-zinc-700"}`}
            >
              <span
                className={`absolute top-0.5 size-[18px] rounded-full bg-white shadow transition-[left] ${
                  value.rotate ? "left-[16px]" : "left-0.5"
                }`}
              />
            </span>
          </button>
        </>
      )}
    </div>
  );
}

/** Kompakte Beschreibung für Pills: „Alle 2 Wo. · ⇄ · noch 3×“. */
export function RecurrencePill({
  recurrence,
  today,
  onClick,
}: {
  recurrence: Recurrence;
  today: string;
  onClick?: () => void;
}) {
  const extra =
    recurrence.end_type === "count" && recurrence.remaining_count
      ? `noch ${recurrence.remaining_count}×`
      : recurrence.end_type === "date" && recurrence.end_date
        ? `bis ${today ? formatShortDate(recurrence.end_date, today) : formatNumericDate(recurrence.end_date)}`
        : null;
  return (
    <button type="button" onClick={onClick} title="Wiederholung ändern" className={`${META_PILL} ${NEUTRAL_PILL}`}>
      <Repeat className="size-3" />
      {recurrenceLabel(recurrence)}
      {recurrence.rotate && <ArrowLeftRight className="size-3 text-zinc-500" aria-label="abwechselnd" />}
      {extra && <span className="text-zinc-500">· {extra}</span>}
    </button>
  );
}

// ---------- Zeitaufwand ----------

const MINUTE_PRESETS: Array<[number, string]> = [
  [10, "10m"],
  [15, "15m"],
  [30, "30m"],
  [45, "45m"],
  [60, "1h"],
  [120, "2h"],
];

export function EstimatePickerContent({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (m: number | null) => void;
}) {
  const [custom, setCustom] = useState(value && !MINUTE_PRESETS.some(([m]) => m === value) ? String(value) : "");
  function commitCustom() {
    const v = clampInt(custom, 1, MAX_MINUTES);
    if (v !== null) onChange(v);
  }
  return (
    <div className="w-60 space-y-2 p-1">
      <div className={sectionTitle}>Wie lange dauert&apos;s</div>
      <div className="grid grid-cols-3 gap-1.5">
        {MINUTE_PRESETS.map(([m, label]) => (
          <button key={m} type="button" onClick={() => onChange(m)} className={`${chip(value === m)} justify-center`}>
            {label}
          </button>
        ))}
      </div>
      <form
        className="flex items-center gap-2 px-1 text-sm text-zinc-400"
        onSubmit={(e) => {
          e.preventDefault();
          commitCustom();
        }}
      >
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_MINUTES}
          value={custom}
          placeholder="…"
          onChange={(e) => setCustom(e.target.value)}
          onBlur={() => custom && commitCustom()}
          aria-label="Eigene Minuten"
          className={numInput}
        />
        Min.
        <button
          type="submit"
          disabled={!custom}
          className="ml-auto flex h-8 items-center rounded-lg px-2.5 text-xs text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-40"
        >
          Übernehmen
        </button>
      </form>
      {value !== null && (
        <>
          <div className="h-px bg-zinc-800" />
          <MenuItem icon={<X className="size-4" />} onClick={() => onChange(null)} danger>
            Entfernen
          </MenuItem>
        </>
      )}
    </div>
  );
}

export function EstimatePill({ minutes, onClick }: { minutes: number; onClick?: () => void }) {
  return (
    <button type="button" onClick={onClick} title="Zeitaufwand ändern" className={`${META_PILL} ${NEUTRAL_PILL}`}>
      <Timer className="size-3" />
      {formatMinutes(minutes)}
    </button>
  );
}
