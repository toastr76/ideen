"use client";

import { memo, useCallback, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import {
  Archive,
  ArchiveRestore,
  CalendarDays,
  Check,
  ChevronRight,
  CloudOff,
  Copy,
  Ellipsis,
  Pencil,
  Pin,
  PinOff,
  Trash2,
} from "lucide-react";
import type { ClientIdea, IdeaPatch, Subnote } from "@/lib/types";
import { STATUS_META } from "@/lib/status";
import { formatDue } from "@/lib/dates";
import { copyText, formatFull, formatRelative } from "@/lib/client-utils";
import { ideaToMarkdown } from "@/lib/markdown";
import { toggleCheckLine } from "@/lib/richtext";
import AutoTextarea from "./AutoTextarea";
import RichText from "./RichText";
import Subnotes from "./Subnotes";
import { DuePickerContent, DuePill } from "./DuePicker";
import { MenuItem, PopoverPanel, useDismiss } from "./Popover";
import { EmptyDot, StatusDot, StatusPickerContent } from "./StatusDot";

interface Props {
  idea: ClientIdea;
  now: number;
  today: string;
  mod: string;
  activeTag: string | null;
  online: boolean;
  onUpdate: (id: string, patch: IdeaPatch) => void;
  onArchive: (idea: ClientIdea) => void;
  onDelete: (idea: ClientIdea) => void;
  onTagClick: (tag: string) => void;
}

type PopoverKind = "status" | "due" | "more" | null;

/** Auf Geräten mit Hover erst beim Hover sichtbar, auf Touch immer. */
const HOVER_REVEAL =
  "[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100";

function ActionButton({
  label,
  onClick,
  children,
  danger,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`flex size-8 items-center justify-center rounded-lg text-zinc-500 transition md:size-7 ${
        danger ? "hover:bg-red-500/10 hover:text-red-400" : "hover:bg-zinc-800/70 hover:text-zinc-200"
      }`}
    >
      {children}
    </button>
  );
}

function IdeaCard({ idea, now, today, mod, activeTag, online, onUpdate, onArchive, onDelete, onTagClick }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(idea.content);
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [popover, setPopover] = useState<PopoverKind>(null);
  const footerRef = useRef<HTMLDivElement | null>(null);

  const closePopover = useCallback(() => setPopover(null), []);
  useDismiss(footerRef, popover !== null, closePopover);
  const toggle = (kind: Exclude<PopoverKind, null>) => setPopover((p) => (p === kind ? null : kind));

  function startEdit() {
    setPopover(null);
    setDraft(idea.content);
    setEditing(true);
  }

  function save() {
    const text = draft.trim();
    if (text && text !== idea.content) onUpdate(idea.id, { content: text });
    setEditing(false);
  }

  function onEditKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setEditing(false);
    } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      save();
    }
  }

  function onDoubleClick(e: MouseEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("a,button")) return;
    startEdit();
  }

  async function copy() {
    setPopover(null);
    if (await copyText(ideaToMarkdown(idea))) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    }
  }

  const setSubnotes = useCallback(
    (next: Subnote[]) => onUpdate(idea.id, { subnotes: next }),
    [onUpdate, idea.id],
  );

  const offline = idea.pending === true || (!online && idea.pending !== undefined);
  const total = idea.subnotes.length;
  const done = idea.subnotes.filter((s) => s.done).length;
  const due = idea.due_date && today ? formatDue(idea.due_date, today) : null;

  return (
    <article
      className={`group animate-spark-in rounded-xl border bg-card transition-colors hover:bg-card-hover ${
        editing ? "border-zinc-700" : idea.is_pinned ? "border-amber-400/20" : "border-zinc-800/70"
      }`}
    >
      {editing ? (
        <div className="p-3">
          <AutoTextarea
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onEditKey}
            onFocus={(e) => {
              const len = e.currentTarget.value.length;
              e.currentTarget.setSelectionRange(len, len);
            }}
            aria-label="Idee bearbeiten"
            className="block w-full bg-transparent px-1 text-base leading-relaxed text-zinc-100 outline-none md:text-[15px]"
          />
          <div className="mt-2 flex items-center justify-end gap-2">
            <span className="mr-auto hidden px-1 text-xs text-zinc-600 md:inline">
              Esc abbrechen · {mod} ↵ speichern
            </span>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="h-8 rounded-lg px-3 text-sm text-zinc-400 transition hover:bg-zinc-800/70 hover:text-zinc-200"
            >
              Abbrechen
            </button>
            <button
              type="button"
              onClick={save}
              disabled={!draft.trim()}
              className="h-8 rounded-lg bg-zinc-100 px-3 text-sm font-medium text-zinc-900 transition hover:bg-white disabled:bg-zinc-800 disabled:text-zinc-500"
            >
              Speichern
            </button>
          </div>
        </div>
      ) : (
        <div className="px-4 pt-3" onDoubleClick={onDoubleClick}>
          <RichText
            content={idea.content}
            activeTag={activeTag}
            onTagClick={onTagClick}
            onToggleCheck={(line) => onUpdate(idea.id, { content: toggleCheckLine(idea.content, line) })}
          />
        </div>
      )}

      <Subnotes
        subnotes={idea.subnotes}
        open={expanded && !editing}
        activeTag={activeTag}
        onChange={setSubnotes}
        onTagClick={onTagClick}
      />

      {!editing && (
        <div ref={footerRef} className="relative flex items-center gap-1 py-1.5 pl-2 pr-1.5">
          {/* Links: Status · Zeit · Fälligkeit · Unterpunkte */}
          <div className="flex min-w-0 flex-1 items-center gap-1.5 text-xs text-zinc-600">
            <button
              type="button"
              onClick={() => toggle("status")}
              aria-label={idea.status ? `Status: ${STATUS_META[idea.status].label}` : "Status setzen"}
              title={idea.status ? STATUS_META[idea.status].label : "Status"}
              className={`flex size-7 shrink-0 items-center justify-center rounded-md transition hover:bg-zinc-800/70 ${
                idea.status || popover === "status" ? "" : HOVER_REVEAL
              } ${idea.status ? "" : "opacity-60"}`}
            >
              {idea.status ? <StatusDot status={idea.status} className="size-3" /> : <EmptyDot className="size-3" />}
            </button>

            {idea.is_pinned && <Pin className="size-3 shrink-0 text-amber-400/70" />}
            <time
              dateTime={idea.created_at}
              title={formatFull(idea.created_at)}
              suppressHydrationWarning
              className="shrink-0"
            >
              {formatRelative(idea.created_at, now)}
            </time>

            {due && <DuePill label={due.label} state={due.state} onClick={() => toggle("due")} />}

            <button
              type="button"
              onClick={() => setExpanded((x) => !x)}
              aria-expanded={expanded}
              aria-label={expanded ? "Unterpunkte zuklappen" : "Unterpunkte aufklappen"}
              title="Unterpunkte"
              className={`flex h-7 shrink-0 items-center gap-0.5 rounded-md px-1.5 transition hover:bg-zinc-800/70 hover:text-zinc-300 ${
                total > 0 || expanded ? "text-zinc-500" : `${HOVER_REVEAL} text-zinc-600`
              }`}
            >
              <ChevronRight
                className={`size-3.5 transition-transform duration-200 ease-out ${expanded ? "rotate-90" : ""}`}
              />
              {total > 0 && (
                <span className={`tabular-nums ${done === total ? "text-zinc-600" : ""}`}>
                  {done > 0 ? `${done}/${total}` : total}
                </span>
              )}
            </button>

            {offline && (
              <span className="flex min-w-0 items-center gap-1 text-amber-300/70" title="Offline – wird synchronisiert">
                <CloudOff className="size-3 shrink-0" />
                <span className="truncate">Offline – wird synchronisiert</span>
              </span>
            )}
          </div>

          {/* Rechts: Desktop – alle Aktionen beim Hover */}
          <div className="hidden items-center transition-opacity focus-within:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:flex [@media(hover:hover)]:opacity-0">
            <ActionButton
              label={idea.is_pinned ? "Lösen" : "Anpinnen"}
              onClick={() => onUpdate(idea.id, { is_pinned: !idea.is_pinned })}
            >
              {idea.is_pinned ? <PinOff className="size-[15px]" /> : <Pin className="size-[15px]" />}
            </ActionButton>
            <ActionButton label="Fälligkeit" onClick={() => toggle("due")}>
              <CalendarDays className="size-[15px]" />
            </ActionButton>
            <ActionButton label="Als Markdown kopieren" onClick={copy}>
              {copied ? <Check className="size-[15px] text-emerald-400" /> : <Copy className="size-[15px]" />}
            </ActionButton>
            <ActionButton label="Bearbeiten" onClick={startEdit}>
              <Pencil className="size-[15px]" />
            </ActionButton>
            <ActionButton label={idea.is_archived ? "Wiederherstellen" : "Archivieren"} onClick={() => onArchive(idea)}>
              {idea.is_archived ? <ArchiveRestore className="size-[15px]" /> : <Archive className="size-[15px]" />}
            </ActionButton>
            <ActionButton label="Löschen" onClick={() => onDelete(idea)} danger>
              <Trash2 className="size-[15px]" />
            </ActionButton>
          </div>

          {/* Rechts: Touch – Kopieren + Mehr-Menü */}
          <div className="flex items-center [@media(hover:hover)]:hidden">
            <ActionButton label="Als Markdown kopieren" onClick={copy}>
              {copied ? <Check className="size-[15px] text-emerald-400" /> : <Copy className="size-[15px]" />}
            </ActionButton>
            <ActionButton label="Mehr" onClick={() => toggle("more")}>
              <Ellipsis className="size-4" />
            </ActionButton>
          </div>

          {popover === "status" && (
            <PopoverPanel label="Status" className="left-1 top-full mt-1">
              <StatusPickerContent
                value={idea.status}
                onChange={(s) => {
                  onUpdate(idea.id, { status: s });
                  setPopover(null);
                }}
              />
            </PopoverPanel>
          )}
          {popover === "due" && (
            <PopoverPanel label="Fälligkeit" className="right-1 top-full mt-1">
              <DuePickerContent
                value={idea.due_date}
                today={today}
                onChange={(d) => {
                  onUpdate(idea.id, { due_date: d });
                  setPopover(null);
                }}
              />
            </PopoverPanel>
          )}
          {popover === "more" && (
            <PopoverPanel label="Aktionen" className="right-1 top-full mt-1 w-52">
              <MenuItem
                icon={idea.is_pinned ? <PinOff className="size-4" /> : <Pin className="size-4" />}
                onClick={() => {
                  onUpdate(idea.id, { is_pinned: !idea.is_pinned });
                  setPopover(null);
                }}
              >
                {idea.is_pinned ? "Lösen" : "Anpinnen"}
              </MenuItem>
              <MenuItem icon={<CalendarDays className="size-4" />} onClick={() => setPopover("due")}>
                Fälligkeit …
              </MenuItem>
              <MenuItem icon={<Pencil className="size-4" />} onClick={startEdit}>
                Bearbeiten
              </MenuItem>
              <MenuItem
                icon={idea.is_archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
                onClick={() => {
                  setPopover(null);
                  onArchive(idea);
                }}
              >
                {idea.is_archived ? "Wiederherstellen" : "Archivieren"}
              </MenuItem>
              <div className="my-1 h-px bg-zinc-800" />
              <MenuItem
                icon={<Trash2 className="size-4" />}
                danger
                onClick={() => {
                  setPopover(null);
                  onDelete(idea);
                }}
              >
                Löschen
              </MenuItem>
            </PopoverPanel>
          )}
        </div>
      )}
    </article>
  );
}

export default memo(IdeaCard);
