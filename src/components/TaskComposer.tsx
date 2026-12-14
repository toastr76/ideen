"use client";

import { useCallback, useRef, useState, type KeyboardEvent, type Ref } from "react";
import { ArrowUp, CalendarDays, Mic, Repeat, Timer } from "lucide-react";
import { formatDue } from "@/lib/dates";
import {
  PRIORITY_META,
  PRIORITY_ORDER,
  formatMinutes,
  nameOf,
  otherRole,
  recurrenceLabel,
  type Assignee,
  type Names,
  type Priority,
  type Recurrence,
  type Role,
} from "@/lib/tasks";
import type { TaskInput } from "@/lib/types";
import { useSpeech } from "@/hooks/useSpeech";
import { DuePickerContent } from "./DuePicker";
import { PopoverPanel, useDismiss } from "./Popover";
import {
  EstimatePickerContent,
  PRIORITY_STYLE,
  PriorityDot,
  RecurrencePickerContent,
  Segmented,
  assigneeOptions,
} from "./TaskPickers";

interface Props {
  role: Role;
  names: Names;
  today: string;
  onSubmit: (input: TaskInput) => void;
  onError: (message: string) => void;
  ref?: Ref<HTMLInputElement>;
}

const DUE_TONE = {
  overdue: "text-[#FF6961]",
  today: "text-[#FFB340]",
  future: "text-zinc-300",
} as const;

type PopoverKind = "due" | "repeat" | "estimate" | null;

export default function TaskComposer({ role, names, today, onSubmit, onError, ref }: Props) {
  const other = otherRole(role);
  const [value, setValue] = useState("");
  const [assignee, setAssignee] = useState<Assignee>(other);
  const [priority, setPriority] = useState<Priority>("normal");
  const [due, setDue] = useState<string | null>(null);
  const [recurrence, setRecurrence] = useState<Recurrence | null>(null);
  const [estimate, setEstimate] = useState<number | null>(null);
  const [popover, setPopover] = useState<PopoverKind>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const speechBase = useRef("");

  const closePopover = useCallback(() => setPopover(null), []);
  useDismiss(toolbarRef, popover !== null, closePopover);
  const toggle = (k: Exclude<PopoverKind, null>) => setPopover((p) => (p === k ? null : k));

  const speech = useSpeech({
    onTranscript: (text) => setValue(speechBase.current + text),
    onError,
  });

  function submit() {
    speech.stop(true);
    const title = value.trim();
    if (!title) return;
    onSubmit({
      title,
      priority,
      assigned_to: assignee,
      due_date: due,
      recurrence,
      estimated_minutes: estimate,
    });
    // Zurück auf Standard: immer für die jeweils andere Person.
    setValue("");
    setAssignee(other);
    setPriority("normal");
    setDue(null);
    setRecurrence(null);
    setEstimate(null);
    setPopover(null);
  }

  function toggleMic() {
    if (speech.listening) {
      speech.stop();
      return;
    }
    speechBase.current = value.trim() ? `${value.replace(/\s+$/, "")} ` : "";
    speech.start();
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      speech.stop();
      e.currentTarget.blur();
      return;
    }
    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  }

  const target =
    assignee === "both" ? "uns beide" : assignee === role ? "mich" : nameOf(assignee as Role, names);
  const dueInfo = due && today ? formatDue(due, today) : null;
  const toolBtn =
    "flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs text-zinc-500 transition hover:bg-zinc-800/60 hover:text-zinc-300";

  return (
    <div className="space-y-2">
      <div className="rounded-2xl border border-zinc-800/70 bg-card transition focus-within:border-zinc-700 focus-within:shadow-[0_0_0_4px_rgba(255,255,255,0.02)]">
        <div className="flex items-center gap-1 pl-4 pr-1.5 pt-1.5">
          <input
            ref={ref}
            value={value}
            onChange={(e) => {
              if (speech.listening) speech.stop(true);
              setValue(e.target.value);
            }}
            onKeyDown={onKeyDown}
            placeholder={speech.listening ? "Sprich jetzt …" : `Neue Aufgabe für ${target} …`}
            aria-label="Neue Aufgabe"
            enterKeyHint="send"
            maxLength={2000}
            className="h-10 min-w-0 flex-1 bg-transparent text-base text-zinc-100 outline-none placeholder:text-zinc-600 md:text-[15px]"
          />
          {speech.supported && (
            <button
              type="button"
              onClick={toggleMic}
              aria-label={speech.listening ? "Aufnahme beenden" : "Diktieren"}
              aria-pressed={speech.listening}
              className={`flex size-9 shrink-0 items-center justify-center rounded-full transition md:size-8 ${
                speech.listening
                  ? "animate-mic bg-[#FF453A]/15 text-[#FF453A]"
                  : "text-zinc-500 hover:bg-zinc-800/60 hover:text-zinc-300"
              }`}
            >
              <Mic className="size-4" />
            </button>
          )}
          <button
            type="button"
            onClick={submit}
            disabled={!value.trim()}
            aria-label="Aufgabe anlegen"
            className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-900 transition hover:bg-white active:scale-95 disabled:bg-zinc-800/80 disabled:text-zinc-600 md:size-8"
          >
            <ArrowUp className="size-4" strokeWidth={2.5} />
          </button>
        </div>

        <div ref={toolbarRef} className="relative flex items-center gap-0.5 overflow-visible px-1.5 pb-1.5">
          <button
            type="button"
            onClick={() => toggle("due")}
            aria-label="Fälligkeit"
            title="Fälligkeit"
            className={`${toolBtn} ${dueInfo ? DUE_TONE[dueInfo.state] : ""}`}
          >
            <CalendarDays className="size-4" />
            {dueInfo && <span className="font-medium">{dueInfo.label}</span>}
          </button>
          <button
            type="button"
            onClick={() => toggle("repeat")}
            aria-label="Wiederholung"
            title="Wiederholung"
            className={`${toolBtn} ${recurrence ? "text-zinc-200" : ""}`}
          >
            <Repeat className="size-4" />
            {recurrence && <span className="font-medium">{recurrenceLabel(recurrence)}</span>}
          </button>
          <button
            type="button"
            onClick={() => toggle("estimate")}
            aria-label="Zeitaufwand"
            title="Zeitaufwand"
            className={`${toolBtn} ${estimate ? "text-zinc-200" : ""}`}
          >
            <Timer className="size-4" />
            {estimate && <span className="font-medium">{formatMinutes(estimate)}</span>}
          </button>

          {popover === "due" && (
            <PopoverPanel label="Fälligkeit" className="left-1 top-full mt-1">
              <DuePickerContent
                value={due}
                today={today}
                onChange={(d) => {
                  setDue(d);
                  setPopover(null);
                }}
              />
            </PopoverPanel>
          )}
          {popover === "repeat" && (
            <PopoverPanel label="Wiederholung" className="left-1 top-full mt-1">
              <RecurrencePickerContent
                value={recurrence}
                today={today}
                assignee={assignee}
                onChange={setRecurrence}
              />
            </PopoverPanel>
          )}
          {popover === "estimate" && (
            <PopoverPanel label="Zeitaufwand" className="left-1 top-full mt-1">
              <EstimatePickerContent
                value={estimate}
                onChange={(m) => {
                  setEstimate(m);
                  setPopover(null);
                }}
              />
            </PopoverPanel>
          )}
        </div>
      </div>

      {/* 1-Tap-Wahlleisten */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Segmented<Assignee>
          label="Für wen"
          value={assignee}
          onChange={setAssignee}
          className="sm:flex-1"
          options={assigneeOptions(role, names).map((o) => ({ value: o.value, label: o.label }))}
        />
        <Segmented<Priority>
          label="Wichtigkeit"
          value={priority}
          onChange={setPriority}
          className="sm:flex-1"
          options={PRIORITY_ORDER.map((p) => ({
            value: p,
            activeClass: PRIORITY_STYLE[p].active,
            label: (
              <>
                <PriorityDot priority={p} />
                {PRIORITY_META[p].label}
              </>
            ),
          }))}
        />
      </div>
    </div>
  );
}
