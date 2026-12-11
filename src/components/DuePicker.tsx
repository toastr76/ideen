"use client";

import { CalendarDays, CalendarX2, Sun, Sunrise } from "lucide-react";
import { addDaysISO, formatShortDate, formatWeekday, nextWeekISO } from "@/lib/dates";
import { MenuItem } from "./Popover";

/** Inhalt des Fälligkeits-Popovers. */
export function DuePickerContent({
  value,
  today,
  onChange,
}: {
  value: string | null;
  today: string;
  onChange: (due: string | null) => void;
}) {
  const tomorrow = addDaysISO(today, 1);
  const nextWeek = nextWeekISO(today);
  return (
    <div className="w-56">
      <MenuItem icon={<Sun className="size-4" />} onClick={() => onChange(today)} hint={formatWeekday(today)}>
        Heute
      </MenuItem>
      <MenuItem icon={<Sunrise className="size-4" />} onClick={() => onChange(tomorrow)} hint={formatWeekday(tomorrow)}>
        Morgen
      </MenuItem>
      <MenuItem
        icon={<CalendarDays className="size-4" />}
        onClick={() => onChange(nextWeek)}
        hint={formatShortDate(nextWeek, today)}
      >
        Nächste Woche
      </MenuItem>
      <div className="my-1 h-px bg-zinc-800" />
      <label className="block px-1 py-1">
        <span className="sr-only">Datum wählen</span>
        <input
          type="date"
          value={value ?? ""}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          className="h-10 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 text-sm text-zinc-200 outline-none focus:border-zinc-600 md:h-8"
        />
      </label>
      {value && (
        <>
          <div className="my-1 h-px bg-zinc-800" />
          <MenuItem icon={<CalendarX2 className="size-4" />} onClick={() => onChange(null)} danger>
            Entfernen
          </MenuItem>
        </>
      )}
    </div>
  );
}

const PILL: Record<"overdue" | "today" | "future", string> = {
  overdue: "bg-[#FF453A]/12 text-[#FF6961] ring-[#FF453A]/25",
  today: "bg-[#FF9F0A]/12 text-[#FFB340] ring-[#FF9F0A]/25",
  future: "bg-zinc-800/60 text-zinc-400 ring-zinc-700/60",
};

export function DuePill({
  label,
  state,
  onClick,
}: {
  label: string;
  state: "overdue" | "today" | "future";
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Fälligkeit ändern"
      className={`inline-flex h-5 shrink-0 items-center gap-1 rounded-full px-2 text-[11px] font-medium ring-1 ring-inset transition hover:brightness-125 ${PILL[state]}`}
    >
      <CalendarDays className="size-3" />
      {label}
    </button>
  );
}
