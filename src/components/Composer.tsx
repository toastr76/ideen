"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type Ref } from "react";
import { ArrowUp, CalendarDays, CornerDownLeft, Mic } from "lucide-react";
import type { IdeaExtras } from "@/lib/types";
import type { Status } from "@/lib/status";
import { STATUS_META } from "@/lib/status";
import { formatDue } from "@/lib/dates";
import { useSpeech } from "@/hooks/useSpeech";
import AutoTextarea from "./AutoTextarea";
import { DuePickerContent } from "./DuePicker";
import { PopoverPanel, useDismiss } from "./Popover";
import { EmptyDot, StatusDot, StatusPickerContent } from "./StatusDot";

interface Props {
  onSubmit: (content: string, extras: IdeaExtras) => void;
  enterToSend: boolean;
  onToggleMode: () => void;
  mod: string;
  today: string;
  onError: (message: string) => void;
  ref?: Ref<HTMLTextAreaElement>;
}

const DUE_TONE = {
  overdue: "text-[#FF6961]",
  today: "text-[#FFB340]",
  future: "text-zinc-300",
} as const;

// Mobile: Composer klebt unten → Popover öffnet nach oben. Desktop: nach unten.
const PANEL_POS = "left-0 bottom-full mb-2 md:bottom-auto md:top-full md:mb-0 md:mt-2";

export default function Composer({ onSubmit, enterToSend, onToggleMode, mod, today, onError, ref }: Props) {
  const [value, setValue] = useState("");
  const [status, setStatus] = useState<Status | null>(null);
  const [due, setDue] = useState<string | null>(null);
  const [popover, setPopover] = useState<"status" | "due" | null>(null);
  const inner = useRef<HTMLTextAreaElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const speechBase = useRef("");

  const closePopover = useCallback(() => setPopover(null), []);
  useDismiss(toolbarRef, popover !== null, closePopover);

  const speech = useSpeech({
    onTranscript: (text) => setValue(speechBase.current + text),
    onError,
  });

  // Desktop: sofort tippbereit. Mobile: keine aufpoppende Tastatur.
  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) inner.current?.focus();
  }, []);

  function submit() {
    speech.stop(true);
    const text = value.trim();
    if (!text) return;
    onSubmit(text, { status, due_date: due });
    setValue("");
    setStatus(null);
    setDue(null);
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

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Escape") {
      speech.stop();
      e.currentTarget.blur();
      return;
    }
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    if (e.metaKey || e.ctrlKey || (enterToSend && !e.shiftKey)) {
      e.preventDefault();
      submit();
    }
  }

  const hasText = value.trim().length > 0;
  const dueInfo = due && today ? formatDue(due, today) : null;
  const toolBtn =
    "flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs text-zinc-500 transition hover:bg-zinc-800/60 hover:text-zinc-300";

  return (
    <div
      data-composer-dock
      className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-800/70 bg-bg/90 px-3 pb-[calc(var(--safe-bottom)+0.75rem)] pt-3 backdrop-blur-xl md:static md:z-auto md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none"
    >
      <div className="mx-auto max-w-2xl rounded-2xl border border-zinc-800/70 bg-card transition focus-within:border-zinc-700 focus-within:shadow-[0_0_0_4px_rgba(255,255,255,0.02)]">
        <AutoTextarea
          ref={(el) => {
            inner.current = el;
            if (typeof ref === "function") ref(el);
            else if (ref) ref.current = el;
          }}
          value={value}
          onChange={(e) => {
            // Manuelles Tippen beendet die Diktier-Session (Text bleibt erhalten).
            if (speech.listening) speech.stop(true);
            setValue(e.target.value);
          }}
          onKeyDown={onKeyDown}
          maxHeight={320}
          placeholder={speech.listening ? "Sprich jetzt …" : "Neue Idee …  #tag"}
          aria-label="Neue Idee"
          enterKeyHint={enterToSend ? "send" : "enter"}
          className="block w-full bg-transparent px-4 pt-3 text-base text-zinc-100 outline-none placeholder:text-zinc-600 md:text-[15px]"
        />
        <div ref={toolbarRef} className="relative flex items-center gap-0.5 px-1.5 pb-1.5 pt-1">
          <button
            type="button"
            onClick={() => setPopover((p) => (p === "status" ? null : "status"))}
            aria-label={status ? `Status: ${STATUS_META[status].label}` : "Status wählen"}
            title={status ? STATUS_META[status].label : "Status"}
            className="flex size-8 items-center justify-center rounded-lg transition hover:bg-zinc-800/60"
          >
            {status ? <StatusDot status={status} glow className="size-3" /> : <EmptyDot className="size-3" />}
          </button>

          <button
            type="button"
            onClick={() => setPopover((p) => (p === "due" ? null : "due"))}
            aria-label="Fälligkeit"
            title="Fälligkeit"
            className={`${toolBtn} ${dueInfo ? DUE_TONE[dueInfo.state] : ""}`}
          >
            <CalendarDays className="size-4" />
            {dueInfo && <span className="font-medium">{dueInfo.label}</span>}
          </button>

          {speech.supported && (
            <button
              type="button"
              onClick={toggleMic}
              aria-label={speech.listening ? "Aufnahme beenden" : "Diktieren"}
              aria-pressed={speech.listening}
              title={speech.listening ? "Aufnahme beenden" : "Diktieren"}
              className={`flex size-8 items-center justify-center rounded-full transition ${
                speech.listening
                  ? "animate-mic bg-[#FF453A]/15 text-[#FF453A]"
                  : "text-zinc-500 hover:bg-zinc-800/60 hover:text-zinc-300"
              }`}
            >
              <Mic className="size-4" />
            </button>
          )}

          <div className="flex-1" />

          <button type="button" onClick={onToggleMode} title="Speichern-Taste umschalten" className={toolBtn}>
            <CornerDownLeft className="size-3.5" />
            <span className="hidden sm:inline">
              {enterToSend ? "↵ speichert · ⇧↵ neue Zeile" : `${mod} ↵ speichert`}
            </span>
            <span className="sm:hidden">{enterToSend ? "↵" : `${mod}↵`}</span>
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!hasText}
            aria-label="Speichern"
            className="ml-1 flex size-8 items-center justify-center rounded-lg bg-zinc-100 text-zinc-900 transition hover:bg-white active:scale-95 disabled:bg-zinc-800/80 disabled:text-zinc-600"
          >
            <ArrowUp className="size-4" strokeWidth={2.5} />
          </button>

          {popover === "status" && (
            <PopoverPanel label="Status wählen" className={PANEL_POS} autoFlip={false}>
              <StatusPickerContent
                value={status}
                onChange={(s) => {
                  setStatus(s);
                  setPopover(null);
                }}
              />
            </PopoverPanel>
          )}
          {popover === "due" && (
            <PopoverPanel label="Fälligkeit" className={PANEL_POS} autoFlip={false}>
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
        </div>
      </div>
    </div>
  );
}
