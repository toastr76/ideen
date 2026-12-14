"use client";

import { memo, useCallback, useRef, useState, type KeyboardEvent } from "react";
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronRight,
  CloudOff,
  Ellipsis,
  Pencil,
  Repeat,
  Timer,
  Trash2,
} from "lucide-react";
import { formatDue } from "@/lib/dates";
import { formatFull, formatRelative } from "@/lib/client-utils";
import { PRIORITY_META, nameOf, type Assignee, type Names, type Role } from "@/lib/tasks";
import type { ClientTask, Subnote, TaskPatch } from "@/lib/types";
import Subnotes from "./Subnotes";
import { DuePickerContent, DuePill } from "./DuePicker";
import { MenuItem, PopoverPanel, useDismiss } from "./Popover";
import {
  AssigneePickerContent,
  EstimatePickerContent,
  EstimatePill,
  META_PILL,
  PRIORITY_STYLE,
  PriorityDot,
  PriorityPickerContent,
  RecurrencePickerContent,
  RecurrencePill,
} from "./TaskPickers";

interface Props {
  task: ClientTask;
  viewer: Role;
  names: Names;
  today: string;
  now: number;
  online: boolean;
  onToggle: (task: ClientTask) => void;
  onUpdate: (id: string, patch: TaskPatch) => void;
  onDelete: (task: ClientTask) => void;
}

type PopoverKind = "priority" | "assignee" | "due" | "repeat" | "estimate" | "more" | null;

const noop = () => {};

/** „mir“ / „mich“ / Name – relativ zur betrachtenden Person. */
function fromLabel(r: Role, viewer: Role, names: Names) {
  return r === viewer ? "mir" : nameOf(r, names);
}
function forLabel(a: Assignee, viewer: Role, names: Names) {
  if (a === "both") return "beide";
  return a === viewer ? "mich" : nameOf(a, names);
}

function TaskCard({ task, viewer, names, today, now, online, onToggle, onUpdate, onDelete }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(task.title);
  const [expanded, setExpanded] = useState(false);
  const [popover, setPopover] = useState<PopoverKind>(null);
  const rowRef = useRef<HTMLDivElement | null>(null);

  const closePopover = useCallback(() => setPopover(null), []);
  useDismiss(rowRef, popover !== null, closePopover);
  const toggle = (k: Exclude<PopoverKind, null>) => setPopover((p) => (p === k ? null : k));
  const pick = (patch: TaskPatch) => {
    onUpdate(task.id, patch);
    setPopover(null);
  };

  function startEdit() {
    setPopover(null);
    setDraft(task.title);
    setEditing(true);
  }
  function save() {
    const t = draft.trim();
    if (t && t !== task.title) onUpdate(task.id, { title: t });
    setEditing(false);
  }
  function onEditKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setEditing(false);
    } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      save();
    }
  }

  const setSubnotes = useCallback((next: Subnote[]) => onUpdate(task.id, { subnotes: next }), [onUpdate, task.id]);

  const done = task.is_done;
  const due = task.due_date && today ? formatDue(task.due_date, today) : null;
  const total = task.subnotes.length;
  const subDone = task.subnotes.filter((s) => s.done).length;
  const offline = task.pending === true || (!online && task.pending !== undefined);

  return (
    <article
      className={`group animate-spark-in rounded-xl border bg-card transition-colors hover:bg-card-hover ${
        !done && task.priority === "high" ? "border-[#FF453A]/25" : "border-zinc-800/70"
      } ${done ? "opacity-70" : ""}`}
    >
      <div ref={rowRef} className="flex items-start gap-1 py-1.5 pl-1.5 pr-1.5">
        {/* Große, runde Checkbox (44px Tap-Fläche) */}
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={done ? "Wieder öffnen" : "Erledigt"}
          onClick={() => onToggle(task)}
          className="group/check flex size-11 shrink-0 items-center justify-center rounded-full"
        >
          <span
            className={`flex size-[22px] items-center justify-center rounded-full border-2 transition ${
              done
                ? "border-[#30D158] bg-[#30D158] text-zinc-950"
                : "border-zinc-600 group-hover/check:border-zinc-400 group-active/check:scale-90"
            }`}
          >
            {done && <Check className="size-3.5" strokeWidth={3.5} />}
          </span>
        </button>

        <div className="min-w-0 flex-1 pt-[11px]">
          {editing ? (
            <div className="-mt-1.5 flex items-center gap-1.5">
              <input
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={onEditKey}
                onBlur={save}
                aria-label="Aufgabe bearbeiten"
                maxLength={2000}
                className="h-9 min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-2 text-base text-zinc-100 outline-none md:text-[15px]"
              />
            </div>
          ) : (
            <p
              onDoubleClick={done ? undefined : startEdit}
              className={`whitespace-pre-wrap break-words text-[15px] leading-snug ${
                done ? "text-zinc-500 line-through decoration-zinc-600" : "text-zinc-100"
              }`}
            >
              {task.title}
            </p>
          )}

          {/* Meta-Zeile */}
          <div className="relative mt-2 flex flex-wrap items-center gap-1.5 pb-1 text-[11px] text-zinc-500">
            {done ? (
              <span className="flex h-6 items-center gap-1" title={task.done_at ? formatFull(task.done_at) : undefined}>
                <Check className="size-3 text-[#30D158]/80" />
                <span suppressHydrationWarning>
                  Erledigt {task.done_at ? formatRelative(task.done_at, now) : ""}
                </span>
                <span className="text-zinc-600">· für {forLabel(task.assigned_to, viewer, names)}</span>
              </span>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => toggle("priority")}
                  title="Wichtigkeit ändern"
                  className={`${META_PILL} ${PRIORITY_STYLE[task.priority].pill}`}
                >
                  <PriorityDot priority={task.priority} className="size-1.5" />
                  {PRIORITY_META[task.priority].label}
                </button>

                <button
                  type="button"
                  onClick={() => toggle("assignee")}
                  title="Empfänger ändern"
                  className="flex h-6 shrink-0 items-center gap-1 rounded-full px-1.5 text-zinc-500 transition hover:bg-zinc-800/70 hover:text-zinc-300"
                >
                  Von {fromLabel(task.created_by, viewer, names)}
                  <ArrowRight className="size-3 opacity-60" />
                  <span className={task.assigned_to === viewer || task.assigned_to === "both" ? "text-zinc-300" : ""}>
                    Für {forLabel(task.assigned_to, viewer, names)}
                  </span>
                </button>

                {due && <DuePill label={due.label} state={due.state} onClick={() => toggle("due")} />}
                {task.recurrence && (
                  <RecurrencePill recurrence={task.recurrence} today={today} onClick={() => toggle("repeat")} />
                )}
                {task.estimated_minutes && (
                  <EstimatePill minutes={task.estimated_minutes} onClick={() => toggle("estimate")} />
                )}

                <button
                  type="button"
                  onClick={() => setExpanded((x) => !x)}
                  aria-expanded={expanded}
                  aria-label={expanded ? "Unterpunkte zuklappen" : "Unterpunkte aufklappen"}
                  title="Unterpunkte / Rückfragen"
                  className={`flex h-6 shrink-0 items-center gap-0.5 rounded-full px-1.5 transition hover:bg-zinc-800/70 hover:text-zinc-300 ${
                    total > 0 || expanded ? "text-zinc-500" : "text-zinc-600"
                  }`}
                >
                  <ChevronRight
                    className={`size-3.5 transition-transform duration-200 ease-out ${expanded ? "rotate-90" : ""}`}
                  />
                  {total > 0 && (
                    <span className="tabular-nums">{subDone > 0 ? `${subDone}/${total}` : total}</span>
                  )}
                </button>
              </>
            )}

            {offline && (
              <span className="flex items-center gap-1 text-amber-300/70" title="Offline – wird synchronisiert">
                <CloudOff className="size-3" />
                Offline
              </span>
            )}

            {popover === "priority" && (
              <PopoverPanel label="Wichtigkeit" className="left-0 top-full mt-1">
                <PriorityPickerContent value={task.priority} onChange={(p) => pick({ priority: p })} />
              </PopoverPanel>
            )}
            {popover === "assignee" && (
              <PopoverPanel label="Für wen" className="left-0 top-full mt-1">
                <AssigneePickerContent
                  value={task.assigned_to}
                  viewer={viewer}
                  names={names}
                  onChange={(a) => pick({ assigned_to: a })}
                />
              </PopoverPanel>
            )}
            {popover === "due" && (
              <PopoverPanel label="Fälligkeit" className="left-0 top-full mt-1">
                <DuePickerContent value={task.due_date} today={today} onChange={(d) => pick({ due_date: d })} />
              </PopoverPanel>
            )}
            {popover === "repeat" && (
              <PopoverPanel label="Wiederholung" className="left-0 top-full mt-1">
                <RecurrencePickerContent
                  value={task.recurrence}
                  today={today}
                  assignee={task.assigned_to}
                  onChange={(r) => onUpdate(task.id, { recurrence: r })}
                />
              </PopoverPanel>
            )}
            {popover === "estimate" && (
              <PopoverPanel label="Zeitaufwand" className="left-0 top-full mt-1">
                <EstimatePickerContent
                  value={task.estimated_minutes}
                  onChange={(m) => pick({ estimated_minutes: m })}
                />
              </PopoverPanel>
            )}
            {popover === "more" && (
              <PopoverPanel label="Aktionen" className="right-0 top-full mt-1 w-52">
                <MenuItem icon={<Pencil className="size-4" />} onClick={startEdit}>
                  Bearbeiten
                </MenuItem>
                <MenuItem icon={<CalendarDays className="size-4" />} onClick={() => setPopover("due")}>
                  Fälligkeit …
                </MenuItem>
                <MenuItem icon={<Repeat className="size-4" />} onClick={() => setPopover("repeat")}>
                  Wiederholung …
                </MenuItem>
                <MenuItem icon={<Timer className="size-4" />} onClick={() => setPopover("estimate")}>
                  Zeitaufwand …
                </MenuItem>
                <div className="my-1 h-px bg-zinc-800" />
                <MenuItem
                  icon={<Trash2 className="size-4" />}
                  danger
                  onClick={() => {
                    setPopover(null);
                    onDelete(task);
                  }}
                >
                  Löschen
                </MenuItem>
              </PopoverPanel>
            )}
          </div>
        </div>

        {done ? (
          <button
            type="button"
            onClick={() => onDelete(task)}
            aria-label="Endgültig löschen"
            title="Endgültig löschen"
            className="mt-1.5 flex size-8 shrink-0 items-center justify-center rounded-lg text-zinc-600 transition hover:bg-red-500/10 hover:text-red-400"
          >
            <Trash2 className="size-[15px]" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => toggle("more")}
            aria-label="Mehr"
            className="mt-1.5 flex size-8 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-zinc-800/70 hover:text-zinc-200"
          >
            <Ellipsis className="size-4" />
          </button>
        )}
      </div>

      {!done && (
        <div className="-mt-1 pb-2 pl-8">
          <Subnotes
            subnotes={task.subnotes}
            open={expanded && !editing}
            activeTag={null}
            onChange={setSubnotes}
            onTagClick={noop}
          />
        </div>
      )}
    </article>
  );
}

export default memo(TaskCard);
