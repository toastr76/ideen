"use client";

import { Hash, X } from "lucide-react";
import { STATUSES, STATUS_META, type Status } from "@/lib/status";
import { StatusDot } from "./StatusDot";

interface Props {
  tags: Array<[string, number]>;
  activeTag: string | null;
  onTag: (tag: string | null) => void;
  statusCounts: Partial<Record<Status, number>>;
  activeStatus: Status | null;
  onStatus: (s: Status | null) => void;
}

export default function FilterBar({ tags, activeTag, onTag, statusCounts, activeStatus, onStatus }: Props) {
  const hasFilter = activeTag !== null || activeStatus !== null;
  return (
    <div className="no-scrollbar -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
      <div className="flex shrink-0 items-center rounded-full border border-zinc-800/70 bg-card px-1">
        {STATUSES.map((s) => {
          const active = activeStatus === s;
          const count = statusCounts[s] ?? 0;
          return (
            <button
              key={s}
              type="button"
              onClick={() => onStatus(active ? null : s)}
              aria-pressed={active}
              aria-label={`${STATUS_META[s].label} (${count})`}
              title={`${STATUS_META[s].label} · ${count}`}
              className={`flex size-7 items-center justify-center rounded-full transition ${
                activeStatus && !active ? "opacity-35 hover:opacity-80" : ""
              }`}
            >
              <StatusDot status={s} glow={active} className={active ? "size-3.5" : "size-3"} />
            </button>
          );
        })}
      </div>

      {hasFilter && (
        <button
          type="button"
          onClick={() => {
            onTag(null);
            onStatus(null);
          }}
          className="flex h-7 shrink-0 items-center gap-1 rounded-full border border-zinc-800/70 px-2.5 text-xs text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
        >
          <X className="size-3" />
          Filter
        </button>
      )}

      {tags.map(([tag, count]) => {
        const isActive = tag === activeTag;
        return (
          <button
            key={tag}
            type="button"
            onClick={() => onTag(isActive ? null : tag)}
            className={`flex h-7 shrink-0 items-center gap-1 rounded-full border px-2.5 text-xs transition ${
              isActive
                ? "border-amber-400/40 bg-amber-400/10 text-amber-200"
                : "border-zinc-800/70 bg-card text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
            }`}
          >
            <Hash className="size-3 opacity-60" />
            {tag}
            <span className={`tabular-nums ${isActive ? "text-amber-300/70" : "text-zinc-600"}`}>{count}</span>
          </button>
        );
      })}
    </div>
  );
}
