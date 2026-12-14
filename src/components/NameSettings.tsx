"use client";

import { useCallback, useRef, useState, type FormEvent } from "react";
import { Check, LoaderCircle, PenLine } from "lucide-react";
import { PopoverPanel, useDismiss } from "./Popover";

export const NAME_MAX_LEN = 30;

/** `value: null` → Standardnamen behalten. Wirft bei Fehler. */
export type SaveName = (value: string | null) => Promise<void>;

function NameForm({
  initial,
  placeholder,
  onSave,
  autoFocus,
  submitLabel = "Speichern",
  large,
}: {
  initial: string;
  placeholder: string;
  onSave: SaveName;
  autoFocus?: boolean;
  submitLabel?: string;
  large?: boolean;
}) {
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = value.trim();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!trimmed || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSave(trimmed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Speichern fehlgeschlagen");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        maxLength={NAME_MAX_LEN}
        placeholder={placeholder}
        autoFocus={autoFocus}
        autoComplete="off"
        autoCapitalize="words"
        enterKeyHint="done"
        aria-label="Name"
        className={`w-full rounded-xl border border-zinc-800 bg-zinc-950/60 px-3.5 text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-zinc-600 ${
          large ? "h-12 text-base" : "h-10 text-base md:h-9 md:text-sm"
        }`}
      />
      {error && <p className="px-1 text-xs text-[#FF453A]">{error}</p>}
      <button
        type="submit"
        disabled={!trimmed || busy}
        className={`flex w-full items-center justify-center gap-2 rounded-xl bg-[#0A84FF] font-medium text-white transition hover:bg-[#0A84FF]/90 disabled:opacity-40 ${
          large ? "h-12 text-base" : "h-10 text-sm md:h-9"
        }`}
      >
        {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}
        {submitLabel}
      </button>
    </form>
  );
}

/** Willkommens-Overlay: Partnerin wählt beim ersten Login einen Namen für den Owner. */
export function NicknameWelcome({
  partnerName,
  defaultOwnerName,
  onSave,
}: {
  partnerName: string;
  defaultOwnerName: string;
  onSave: SaveName;
}) {
  const [skipping, setSkipping] = useState(false);
  const [skipError, setSkipError] = useState<string | null>(null);

  async function skip() {
    setSkipping(true);
    setSkipError(null);
    try {
      await onSave(null);
    } catch (e) {
      setSkipError(e instanceof Error ? e.message : "Speichern fehlgeschlagen");
      setSkipping(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="nickname-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 px-4 pb-[max(var(--safe-bottom),1rem)] pt-[var(--safe-top)] backdrop-blur-md sm:items-center"
    >
      <div className="animate-pop-in w-full max-w-sm rounded-3xl border border-zinc-800/80 bg-zinc-900/95 p-6 shadow-2xl shadow-black/60">
        <div className="mb-5 text-center">
          <div className="mb-3 text-3xl" aria-hidden="true">
            👋
          </div>
          <h2 id="nickname-title" className="text-xl font-semibold tracking-tight text-zinc-100">
            Willkommen, {partnerName}!
          </h2>
          <p className="mt-1.5 text-sm text-zinc-400">Wie möchtest du mich in der App nennen?</p>
        </div>
        <NameForm initial="" placeholder={`z. B. ${defaultOwnerName}, Schatz …`} onSave={onSave} autoFocus large />
        <button
          type="button"
          onClick={() => void skip()}
          disabled={skipping}
          className="mt-3 w-full py-2 text-sm text-zinc-500 transition hover:text-zinc-300 disabled:opacity-50"
        >
          {skipping ? "Speichere …" : `Standard behalten („${defaultOwnerName}“)`}
        </button>
        {skipError && <p className="text-center text-xs text-[#FF453A]">{skipError}</p>}
      </div>
    </div>
  );
}

/** Header-Button: Namen der anderen Person jederzeit ändern. */
export function NameEditButton({ otherName, onSave }: { otherName: string; onSave: SaveName }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(ref, open, close);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={`Namen für ${otherName} ändern`}
        title={`Namen für ${otherName} ändern`}
        aria-expanded={open}
        className="flex size-9 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-zinc-800/50 hover:text-zinc-200"
      >
        <PenLine className="size-4" />
      </button>
      {open && (
        <PopoverPanel label="Namen ändern" className="right-0 top-full mt-1 w-72 p-3">
          <p className="mb-2.5 px-0.5 text-xs text-zinc-500">
            So heißt {otherName} bei dir – in der App und in deinen Push-Nachrichten.
          </p>
          <NameForm
            initial={otherName}
            placeholder={otherName}
            autoFocus
            onSave={async (v) => {
              await onSave(v);
              close();
            }}
          />
        </PopoverPanel>
      )}
    </div>
  );
}
