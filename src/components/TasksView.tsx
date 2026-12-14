"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ChevronRight, LogOut, Repeat } from "lucide-react";
import { createLocalStore } from "@/lib/local-store";
import { formatShortDate } from "@/lib/dates";
import { isTypingTarget } from "@/lib/client-utils";
import {
  PRIORITY_META,
  PRIORITY_ORDER,
  isFor,
  nameOf,
  otherRole,
  type Names,
  type Priority,
  type Role,
} from "@/lib/tasks";
import type { ClientTask, Task, TaskInput, TaskPatch } from "@/lib/types";
import type { RealtimeState } from "@/hooks/useRealtimeSync";
import Logo from "./Logo";
import TaskCard from "./TaskCard";
import TaskComposer from "./TaskComposer";
import { PriorityDot } from "./TaskPickers";
import type { ToastData } from "./Toast";

type AssigneeFilter = "mine" | "other" | "both" | "all";
const filterStore = createLocalStore<AssigneeFilter>("spark:task-filter", "all");

interface Props {
  role: Role;
  names: Names;
  tasks: ClientTask[];
  realtime: RealtimeState;
  online: boolean;
  today: string;
  now: number;
  active: boolean;
  headerTop?: ReactNode;
  headerActions?: ReactNode;
  create: (input: TaskInput) => void;
  update: (id: string, patch: TaskPatch) => Promise<{ spawnedTask: Task | null } | null>;
  remove: (id: string) => void;
  removeNow: (id: string) => void;
  undoRemove: (id: string) => void;
  showToast: (t: Omit<ToastData, "id">) => void;
  onLogout: () => void;
}

const PRIO_RANK = (p: Priority) => PRIORITY_META[p].rank;

/** Dringend → Normal → Locker, dann Fälligkeit (ohne Datum zuletzt), dann neueste zuerst. */
function compareOpen(a: Task, b: Task): number {
  return (
    PRIO_RANK(a.priority) - PRIO_RANK(b.priority) ||
    (a.due_date ?? "9999-12-31").localeCompare(b.due_date ?? "9999-12-31") ||
    Date.parse(b.created_at) - Date.parse(a.created_at)
  );
}

function FilterPill({
  active,
  onClick,
  children,
  count,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  count?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs transition md:h-7 md:px-2.5 ${
        active
          ? "border-zinc-600 bg-zinc-100 text-zinc-900"
          : "border-zinc-800/70 bg-card text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
      }`}
    >
      {children}
      {count !== undefined && count > 0 && (
        <span className={`tabular-nums ${active ? "text-zinc-500" : "text-zinc-600"}`}>{count}</span>
      )}
    </button>
  );
}

export default function TasksView({
  role,
  names,
  tasks,
  realtime,
  online,
  today,
  now,
  active,
  headerTop,
  headerActions,
  create,
  update,
  remove,
  removeNow,
  undoRemove,
  showToast,
  onLogout,
}: Props) {
  const other = otherRole(role);
  const filter = useSyncExternalStore(filterStore.subscribe, filterStore.get, filterStore.getServer);
  const [prioFilter, setPrioFilter] = useState<Priority | null>(null);
  const [recurringOnly, setRecurringOnly] = useState(false);
  const [doneOpen, setDoneOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const matchesAssignee = useCallback(
    (t: Task, f: AssigneeFilter) =>
      f === "all" ||
      (f === "mine" && isFor(t.assigned_to, role)) ||
      (f === "other" && isFor(t.assigned_to, other)) ||
      (f === "both" && t.assigned_to === "both"),
    [role, other],
  );

  const { open, done, counts, recurringCount } = useMemo(() => {
    const open: ClientTask[] = [];
    const done: ClientTask[] = [];
    const counts: Record<AssigneeFilter, number> = { mine: 0, other: 0, both: 0, all: 0 };
    let recurringCount = 0;
    for (const t of tasks) {
      if (!t.is_done) {
        for (const f of ["mine", "other", "both", "all"] as const) if (matchesAssignee(t, f)) counts[f]++;
        if (t.recurrence) recurringCount++;
      }
      if (!matchesAssignee(t, filter)) continue;
      if (prioFilter && t.priority !== prioFilter) continue;
      if (recurringOnly && !t.recurrence) continue;
      (t.is_done ? done : open).push(t);
    }
    open.sort(compareOpen);
    done.sort((a, b) => Date.parse(b.done_at ?? b.updated_at) - Date.parse(a.done_at ?? a.updated_at));
    return { open, done, counts, recurringCount };
  }, [tasks, filter, prioFilter, recurringOnly, matchesAssignee]);

  // ---------- Aktionen ----------
  const assigneeText = useCallback(
    (a: Task["assigned_to"]) => (a === "both" ? "für euch beide" : a === role ? "für dich" : `für ${nameOf(a, names)}`),
    [role, names],
  );

  const handleToggle = useCallback(
    async (task: ClientTask) => {
      const next = !task.is_done;
      if (!next) {
        void update(task.id, { is_done: false });
        return;
      }
      if (!task.recurrence) {
        void update(task.id, { is_done: true });
        showToast({
          message: "Erledigt",
          action: { label: "Rückgängig", onClick: () => void update(task.id, { is_done: false }) },
        });
        return;
      }
      // Wiederkehrend: Server legt die nächste Runde an → Datum im Toast anzeigen.
      const res = await update(task.id, { is_done: true });
      if (!res) return;
      const spawned = res.spawnedTask;
      const undo = () => {
        if (spawned) removeNow(spawned.id);
        void update(task.id, { is_done: false, recurrence_spawned: false });
      };
      showToast({
        duration: 6000,
        message: spawned?.due_date
          ? `Erledigt · Nächste Runde am ${formatShortDate(spawned.due_date, today || spawned.due_date)} (${assigneeText(spawned.assigned_to)})`
          : task.recurrence_spawned
            ? "Erledigt"
            : "Erledigt · Wiederholung beendet",
        action: { label: "Rückgängig", onClick: undo },
      });
    },
    [update, removeNow, showToast, today, assigneeText],
  );

  const handleUpdate = useCallback((id: string, patch: TaskPatch) => void update(id, patch), [update]);

  const handleDelete = useCallback(
    (task: ClientTask) => {
      remove(task.id);
      showToast({
        message: "Aufgabe gelöscht",
        duration: 5000,
        action: { label: "Rückgängig", onClick: () => undoRemove(task.id) },
      });
    },
    [remove, undoRemove, showToast],
  );

  // N → neue Aufgabe
  useEffect(() => {
    if (!active) return;
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);

  const renderCard = (t: ClientTask) => (
    <TaskCard
      key={t.id}
      task={t}
      viewer={role}
      names={names}
      today={today}
      now={now}
      online={online}
      onToggle={handleToggle}
      onUpdate={handleUpdate}
      onDelete={handleDelete}
    />
  );

  const filtering = filter !== "all" || prioFilter !== null || recurringOnly;

  return (
    <div className="min-h-dvh pb-[calc(var(--safe-bottom)+6rem)] md:pb-16">
      <header className="sticky top-0 z-20 border-b border-zinc-800/50 bg-bg/85 pt-[var(--safe-top)] backdrop-blur-xl">
        {headerTop}
        <div className="mx-auto flex h-12 max-w-2xl items-center gap-2 px-4">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="flex min-w-0 items-center gap-2 rounded-lg pr-1 text-zinc-100"
            aria-label="Nach oben"
          >
            <Logo className="size-5 shrink-0" />
            <span className="truncate text-sm font-semibold tracking-tight">Aufgaben</span>
            <span
              title={realtime === "live" ? "Live-Sync aktiv" : online ? "Verbinde …" : "Offline"}
              className={`size-1.5 shrink-0 rounded-full ${
                !online ? "bg-zinc-600" : realtime === "live" ? "bg-emerald-400/80" : "bg-amber-400/60"
              }`}
            />
          </button>
          <div className="flex-1" />
          {headerActions}
          <button
            type="button"
            onClick={onLogout}
            aria-label="Abmelden"
            title="Abmelden"
            className="flex size-9 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-zinc-800/50 hover:text-zinc-200"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-5 px-4 pt-4 md:pt-6">
        <TaskComposer
          ref={inputRef}
          role={role}
          names={names}
          today={today}
          onSubmit={create}
          onError={(message) => showToast({ message })}
        />

        {/* Filterleiste */}
        <div className="no-scrollbar -mx-4 flex items-center gap-1.5 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
          <FilterPill active={filter === "mine"} onClick={() => filterStore.set("mine")} count={counts.mine}>
            Für mich
          </FilterPill>
          <FilterPill active={filter === "other"} onClick={() => filterStore.set("other")} count={counts.other}>
            Für {nameOf(other, names)}
          </FilterPill>
          <FilterPill active={filter === "both"} onClick={() => filterStore.set("both")} count={counts.both}>
            Beide
          </FilterPill>
          <FilterPill active={filter === "all"} onClick={() => filterStore.set("all")} count={counts.all}>
            Alle
          </FilterPill>

          <div className="mx-0.5 h-4 w-px shrink-0 bg-zinc-800" />

          <div className="flex shrink-0 items-center rounded-full border border-zinc-800/70 bg-card px-1">
            {[...PRIORITY_ORDER].reverse().map((p) => {
              const on = prioFilter === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPrioFilter(on ? null : p)}
                  aria-pressed={on}
                  aria-label={`Nur ${PRIORITY_META[p].label}`}
                  title={PRIORITY_META[p].label}
                  className={`flex size-8 items-center justify-center rounded-full transition md:size-7 ${
                    prioFilter && !on ? "opacity-35 hover:opacity-80" : ""
                  }`}
                >
                  <PriorityDot
                    priority={p}
                    className={on ? "size-3.5 ring-2 ring-white/25" : "size-3"}
                  />
                </button>
              );
            })}
          </div>

          {(recurringCount > 0 || recurringOnly) && (
            <FilterPill active={recurringOnly} onClick={() => setRecurringOnly((v) => !v)} count={recurringCount}>
              <Repeat className="size-3" />
              Wiederkehrend
            </FilterPill>
          )}
        </div>

        {/* Offene Aufgaben */}
        {open.length === 0 ? (
          <p className="py-12 text-center text-sm text-zinc-600">
            {filtering ? "Keine offenen Aufgaben für diesen Filter." : "Alles erledigt. 🎉"}
          </p>
        ) : (
          <section className="space-y-2">{open.map(renderCard)}</section>
        )}

        {/* Erledigt */}
        {done.length > 0 && (
          <section className="space-y-2 pt-2">
            <button
              type="button"
              onClick={() => setDoneOpen((o) => !o)}
              aria-expanded={doneOpen}
              className="flex h-9 items-center gap-1.5 rounded-lg px-1 text-[11px] font-medium uppercase tracking-[0.08em] text-zinc-600 transition hover:text-zinc-400"
            >
              <ChevronRight className={`size-3.5 transition-transform duration-200 ${doneOpen ? "rotate-90" : ""}`} />
              Erledigt
              <span className="tabular-nums">({done.length})</span>
            </button>
            {doneOpen && <div className="space-y-2">{done.map(renderCard)}</div>}
          </section>
        )}
      </main>
    </div>
  );
}
