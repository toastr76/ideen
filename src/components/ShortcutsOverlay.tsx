"use client";

import { X } from "lucide-react";

const Kbd = ({ children }: { children: React.ReactNode }) => (
  <kbd className="inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-zinc-700/80 bg-zinc-900 px-1.5 font-mono text-[11px] text-zinc-300">
    {children}
  </kbd>
);

export default function ShortcutsOverlay({
  open,
  onClose,
  mod,
}: {
  open: boolean;
  onClose: () => void;
  mod: string;
}) {
  if (!open) return null;
  const rows: Array<[React.ReactNode, string]> = [
    [<Kbd key="n">N</Kbd>, "Neue Idee"],
    [<Kbd key="/">/</Kbd>, "Suchen"],
    [
      <span key="s" className="flex gap-1">
        <Kbd>{mod}</Kbd>
        <Kbd>↵</Kbd>
      </span>,
      "Speichern",
    ],
    [<Kbd key="esc">Esc</Kbd>, "Suche leeren / Bearbeiten abbrechen"],
    [<Kbd key="dbl">2× Klick</Kbd>, "Idee bearbeiten"],
    [<Kbd key="?">?</Kbd>, "Diese Übersicht"],
  ];
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Tastenkürzel"
        onClick={(e) => e.stopPropagation()}
        className="animate-toast-in w-full max-w-sm rounded-2xl border border-zinc-800 bg-card p-5 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-medium text-zinc-100">Tastenkürzel</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="rounded-md p-1 text-zinc-500 transition hover:bg-zinc-800 hover:text-zinc-200"
          >
            <X className="size-4" />
          </button>
        </div>
        <ul className="space-y-2.5">
          {rows.map(([keys, label]) => (
            <li key={label} className="flex items-center justify-between text-sm text-zinc-400">
              <span>{label}</span>
              {keys}
            </li>
          ))}
        </ul>
        <p className="mt-4 border-t border-zinc-800/70 pt-3 text-xs leading-relaxed text-zinc-500">
          <span className="text-amber-200/70">#tag</span>, <code className="font-mono">`code`</code>,
          Links und <code className="font-mono">- [ ]</code> Checklisten werden automatisch erkannt. Die Suche
          durchsucht auch Unterpunkte.
        </p>
      </div>
    </div>
  );
}
