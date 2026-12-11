"use client";

import { Ban } from "lucide-react";
import { STATUSES, STATUS_META, type Status } from "@/lib/status";

/** Satter, kleiner Apple-Finder-Tag-Punkt mit Glanz. */
export function StatusDot({
  status,
  glow = false,
  className = "size-3",
}: {
  status: Status;
  glow?: boolean;
  className?: string;
}) {
  const { color } = STATUS_META[status];
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 rounded-full ring-1 ring-inset ring-white/20 transition-shadow ${className}`}
      style={{
        background: `radial-gradient(circle at 35% 30%, rgba(255,255,255,0.35), rgba(255,255,255,0) 55%), ${color}`,
        boxShadow: glow ? `0 0 10px 1px ${color}80` : undefined,
      }}
    />
  );
}

/** Leerer Ring als Platzhalter („kein Status“). */
export function EmptyDot({ className = "size-3" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 rounded-full border border-dashed border-zinc-600 ${className}`}
    />
  );
}

/** Inhalt des Status-Popovers: 5 Farbpunkte + „Kein Status“. */
export function StatusPickerContent({
  value,
  onChange,
}: {
  value: Status | null;
  onChange: (s: Status | null) => void;
}) {
  return (
    <div className="w-max">
      <div className="flex items-center gap-0.5">
        {STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onChange(s)}
            aria-label={STATUS_META[s].label}
            aria-pressed={value === s}
            title={STATUS_META[s].label}
            className={`flex size-9 items-center justify-center rounded-lg transition hover:bg-zinc-800 md:size-8 ${
              value === s ? "bg-zinc-800" : ""
            }`}
          >
            <StatusDot status={s} glow={value === s} className="size-3.5" />
          </button>
        ))}
        <span className="mx-0.5 h-5 w-px bg-zinc-800" />
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-label="Kein Status"
          title="Kein Status"
          className={`flex size-9 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-300 md:size-8 ${
            value === null ? "bg-zinc-800/60" : ""
          }`}
        >
          <Ban className="size-3.5" />
        </button>
      </div>
      <p className="px-2 pb-0.5 pt-1 text-[11px] text-zinc-500">
        {value ? STATUS_META[value].label : "Kein Status"}
      </p>
    </div>
  );
}
