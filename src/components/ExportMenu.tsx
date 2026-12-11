"use client";

import { useCallback, useRef, useState } from "react";
import { Check, ClipboardCopy, FileDown, Share } from "lucide-react";
import type { Idea } from "@/lib/types";
import { ideasToMarkdown } from "@/lib/markdown";
import { copyText } from "@/lib/client-utils";
import { toISODate } from "@/lib/dates";
import { MenuItem, PopoverPanel, useDismiss } from "./Popover";

export default function ExportMenu({
  getIdeas,
  onDone,
}: {
  /** Liefert die aktuell sichtbaren Ideen in Anzeige-Reihenfolge. */
  getIdeas: () => Idea[];
  onDone: (message: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(ref, open, close);

  async function copyAll() {
    const ideas = getIdeas();
    if (await copyText(ideasToMarkdown(ideas, new Date()))) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
      onDone(`${ideas.length} ${ideas.length === 1 ? "Idee" : "Ideen"} kopiert`);
    } else {
      onDone("Kopieren fehlgeschlagen");
    }
    setOpen(false);
  }

  function download() {
    const now = new Date();
    const ideas = getIdeas();
    const blob = new Blob([ideasToMarkdown(ideas, now)], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `spark-${toISODate(now)}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setOpen(false);
  }

  const count = open ? getIdeas().length : 0;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Exportieren"
        aria-expanded={open}
        title="Exportieren"
        className={`flex size-9 items-center justify-center rounded-lg transition ${
          open ? "bg-zinc-800/80 text-zinc-100" : "text-zinc-500 hover:bg-zinc-800/50 hover:text-zinc-200"
        }`}
      >
        {copied ? <Check className="size-4 text-emerald-400" /> : <Share className="size-4" />}
      </button>
      {open && (
        <PopoverPanel label="Exportieren" className="right-0 top-full mt-2 w-64">
          <p className="px-2.5 pb-1 pt-1 text-[11px] text-zinc-500">
            {count} sichtbare {count === 1 ? "Idee" : "Ideen"}
          </p>
          <MenuItem icon={<ClipboardCopy className="size-4" />} onClick={copyAll}>
            Alle sichtbaren als Markdown kopieren
          </MenuItem>
          <MenuItem icon={<FileDown className="size-4" />} onClick={download}>
            Als .md-Datei herunterladen
          </MenuItem>
        </PopoverPanel>
      )}
    </div>
  );
}
