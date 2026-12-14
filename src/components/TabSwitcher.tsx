"use client";

import { Lightbulb, ListChecks } from "lucide-react";

export type Tab = "tasks" | "ideas";

/** Segmented Control „Aufgaben | Ideen“ – groß genug für den Daumen. */
export default function TabSwitcher({
  tab,
  onChange,
  badge,
}: {
  tab: Tab;
  onChange: (t: Tab) => void;
  badge: number;
}) {
  const btn = (active: boolean) =>
    `relative flex h-9 flex-1 items-center justify-center gap-2 rounded-[10px] text-sm font-medium transition ${
      active ? "bg-zinc-800 text-zinc-100 shadow-sm shadow-black/50" : "text-zinc-500 hover:text-zinc-200"
    }`;
  return (
    <div className="mx-auto max-w-2xl px-4 pt-2">
      <div role="tablist" aria-label="Bereich" className="mx-auto flex max-w-md rounded-xl border border-zinc-800/70 bg-card p-0.5">
        <button type="button" role="tab" aria-selected={tab === "tasks"} onClick={() => onChange("tasks")} className={btn(tab === "tasks")}>
          <ListChecks className="size-4" />
          Aufgaben
          {badge > 0 && (
            <span
              aria-label={`${badge} offen`}
              className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#FF453A] px-1 text-[11px] font-semibold tabular-nums leading-none text-white"
            >
              {badge > 99 ? "99+" : badge}
            </span>
          )}
        </button>
        <button type="button" role="tab" aria-selected={tab === "ideas"} onClick={() => onChange("ideas")} className={btn(tab === "ideas")}>
          <Lightbulb className="size-4" />
          Ideen
        </button>
      </div>
    </div>
  );
}
