"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { Check, Plus, X } from "lucide-react";
import type { Subnote } from "@/lib/types";
import { uuid } from "@/lib/client-utils";
import { Inline } from "./RichText";

interface Props {
  subnotes: Subnote[];
  open: boolean;
  activeTag: string | null;
  onChange: (next: Subnote[]) => void;
  onTagClick: (tag: string) => void;
}

function SubnoteRow({
  note,
  activeTag,
  onUpdate,
  onRemove,
  onTagClick,
}: {
  note: Subnote;
  activeTag: string | null;
  onUpdate: (patch: Partial<Subnote>) => void;
  onRemove: () => void;
  onTagClick: (tag: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note.text);

  function commit() {
    const text = draft.trim();
    setEditing(false);
    if (!text) onRemove();
    else if (text !== note.text) onUpdate({ text });
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      commit();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setDraft(note.text);
      setEditing(false);
    }
  }

  return (
    <li className="group/sub flex min-h-9 items-start gap-2.5 md:min-h-8">
      <button
        type="button"
        role="checkbox"
        aria-checked={note.done}
        aria-label={note.done ? "Als offen markieren" : "Als erledigt markieren"}
        onClick={() => onUpdate({ done: !note.done })}
        className={`mt-[9px] flex size-4 shrink-0 items-center justify-center rounded-[5px] border transition md:mt-[7px] ${
          note.done
            ? "border-zinc-600 bg-zinc-600 text-zinc-950"
            : "border-zinc-700 bg-zinc-900 hover:border-zinc-500"
        }`}
      >
        {note.done && <Check className="size-2.5" strokeWidth={3.5} />}
      </button>

      {editing ? (
        <input
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKey}
          onBlur={commit}
          aria-label="Unterpunkt bearbeiten"
          className="h-9 min-w-0 flex-1 bg-transparent text-base text-zinc-100 outline-none md:h-8 md:text-sm"
        />
      ) : (
        <div
          role="button"
          tabIndex={0}
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a,button")) return;
            setDraft(note.text);
            setEditing(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              setDraft(note.text);
              setEditing(true);
            }
          }}
          className={`min-w-0 flex-1 cursor-text whitespace-pre-wrap break-words py-[7px] text-sm leading-snug outline-none md:py-[5px] ${
            note.done ? "text-zinc-500 line-through decoration-zinc-600" : "text-zinc-300"
          }`}
        >
          <Inline text={note.text} activeTag={activeTag} onTagClick={onTagClick} />
        </div>
      )}

      <button
        type="button"
        onClick={onRemove}
        aria-label="Unterpunkt löschen"
        className="flex size-8 shrink-0 items-center justify-center rounded-md text-zinc-600 transition hover:bg-zinc-800/70 hover:text-zinc-300 md:size-7 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/sub:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100"
      >
        <X className="size-3.5" />
      </button>
    </li>
  );
}

export default function Subnotes({ subnotes, open, activeTag, onChange, onTagClick }: Props) {
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  function add() {
    const text = draft.trim();
    if (!text) return;
    onChange([...subnotes, { id: uuid(), text, done: false, created_at: new Date().toISOString() }]);
    setDraft("");
    // Fokus bleibt im Feld → schnelles Hintereinander-Tippen
    inputRef.current?.focus();
  }

  return (
    <div
      className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
        open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
      }`}
      inert={!open}
    >
      <div className="overflow-hidden">
        <div className="mx-4 mt-2 border-t border-zinc-800/60 pt-1.5">
          {subnotes.length > 0 && (
            <ul>
              {subnotes.map((n) => (
                <SubnoteRow
                  key={n.id}
                  note={n}
                  activeTag={activeTag}
                  onTagClick={onTagClick}
                  onUpdate={(patch) => onChange(subnotes.map((s) => (s.id === n.id ? { ...s, ...patch } : s)))}
                  onRemove={() => onChange(subnotes.filter((s) => s.id !== n.id))}
                />
              ))}
            </ul>
          )}
          <div className="flex h-9 items-center gap-2.5 md:h-8">
            <Plus className="size-4 shrink-0 text-zinc-600" />
            <input
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  add();
                } else if (e.key === "Escape") {
                  e.stopPropagation();
                  setDraft("");
                  e.currentTarget.blur();
                }
              }}
              placeholder="Unterpunkt hinzufügen …"
              aria-label="Unterpunkt hinzufügen"
              enterKeyHint="done"
              className="h-full min-w-0 flex-1 bg-transparent text-base text-zinc-200 outline-none placeholder:text-zinc-600 md:text-sm"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
