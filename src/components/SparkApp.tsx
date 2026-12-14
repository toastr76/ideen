"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Archive, Inbox, Keyboard, LogOut, Search, X } from "lucide-react";
import type { ClientIdea, Idea, IdeaExtras, IdeaPatch } from "@/lib/types";
import type { Status } from "@/lib/status";
import { createLocalStore } from "@/lib/local-store";
import { isTypingTarget } from "@/lib/client-utils";
import { logout } from "@/lib/push-client";
import { useIdeas } from "@/hooks/useIdeas";
import { useIsMac, useNow, useOnline, useToday } from "@/hooks/useEnv";
import Composer from "./Composer";
import IdeaCard from "./IdeaCard";
import Logo from "./Logo";
import ExportMenu from "./ExportMenu";
import FilterBar from "./FilterBar";
import ShortcutsOverlay from "./ShortcutsOverlay";
import Toast, { type ToastData } from "./Toast";

const enterModeStore = createLocalStore<boolean>("spark:enter-to-send", false);

type View = "inbox" | "archive";

function matches(idea: Idea, tokens: string[]): boolean {
  if (tokens.length === 0) return true;
  const text = idea.content.toLocaleLowerCase("de-DE");
  return tokens.every((t) => {
    if (t.startsWith("#")) {
      const q = t.slice(1);
      return idea.tags.some((tag) => tag.startsWith(q));
    }
    return (
      text.includes(t) ||
      idea.tags.some((tag) => tag.includes(t)) ||
      idea.subnotes.some((s) => s.text.toLocaleLowerCase("de-DE").includes(t))
    );
  });
}

function Section({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      {title && (
        <h2 className="px-1 text-[11px] font-medium uppercase tracking-[0.08em] text-zinc-600">{title}</h2>
      )}
      {children}
    </section>
  );
}

export default function SparkApp({
  initialIdeas,
  initialError,
  headerTop,
  headerActions,
  active = true,
}: {
  initialIdeas: Idea[];
  initialError: string | null;
  /** Zusätzliche Zeile oben im Header (z. B. Tab-Umschalter). */
  headerTop?: React.ReactNode;
  /** Zusätzliche Buttons rechts im Header (z. B. Push-Glocke). */
  headerActions?: React.ReactNode;
  /** Unsichtbar (anderer Tab) → keine Tastenkürzel. */
  active?: boolean;
}) {
  const [toast, setToast] = useState<ToastData | null>(
    initialError ? { id: 0, message: `Datenbank: ${initialError}`, duration: 8000 } : null,
  );
  const showToast = useCallback((t: Omit<ToastData, "id">) => {
    setToast({ ...t, id: Date.now() + Math.random() });
  }, []);
  const dismissToast = useCallback(() => setToast(null), []);

  const { ideas, realtime, create, update, remove, undoRemove } = useIdeas(initialIdeas, {
    onError: (message) => showToast({ message }),
    onUnauthorized: () => window.location.reload(),
  });

  const [view, setView] = useState<View>("inbox");
  const [query, setQuery] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<Status | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const deferredQuery = useDeferredValue(query);

  const enterToSend = useSyncExternalStore(enterModeStore.subscribe, enterModeStore.get, enterModeStore.getServer);
  const isMac = useIsMac();
  const mod = isMac ? "⌘" : "Ctrl";
  const now = useNow();
  const today = useToday();
  const online = useOnline();

  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  // ---------- Ableitungen ----------
  const viewIdeas = useMemo(
    () => ideas.filter((i) => (view === "archive" ? i.is_archived : !i.is_archived)),
    [ideas, view],
  );
  const archivedCount = useMemo(() => ideas.filter((i) => i.is_archived).length, [ideas]);

  const tagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const i of viewIdeas) for (const t of i.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "de"));
  }, [viewIdeas]);

  const statusCounts = useMemo(() => {
    const counts: Partial<Record<Status, number>> = {};
    for (const i of viewIdeas) if (i.status) counts[i.status] = (counts[i.status] ?? 0) + 1;
    return counts;
  }, [viewIdeas]);

  const filtered = useMemo(() => {
    const tokens = deferredQuery.toLocaleLowerCase("de-DE").split(/\s+/).filter(Boolean);
    return viewIdeas.filter(
      (i) =>
        (!activeTag || i.tags.includes(activeTag)) &&
        (!statusFilter || i.status === statusFilter) &&
        matches(i, tokens),
    );
  }, [viewIdeas, activeTag, statusFilter, deferredQuery]);

  // Sektionen: Angepinnt → Fällig (heute/überfällig) → Rest
  const { pinned, dueNow, rest } = useMemo(() => {
    if (view !== "inbox") return { pinned: [], dueNow: [], rest: filtered };
    const pinned: ClientIdea[] = [];
    const dueNow: ClientIdea[] = [];
    const rest: ClientIdea[] = [];
    for (const i of filtered) {
      if (i.is_pinned) pinned.push(i);
      else if (today && i.due_date && i.due_date <= today) dueNow.push(i);
      else rest.push(i);
    }
    dueNow.sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? ""));
    return { pinned, dueNow, rest };
  }, [filtered, view, today]);

  const getVisibleIdeas = useCallback(() => [...pinned, ...dueNow, ...rest], [pinned, dueNow, rest]);

  // ---------- Aktionen ----------
  const handleCreate = useCallback(
    (content: string, extras: IdeaExtras) => {
      create(content, extras);
      if (view === "archive") setView("inbox");
    },
    [create, view],
  );

  const handleUpdate = useCallback(
    (id: string, patch: IdeaPatch) => {
      void update(id, patch);
    },
    [update],
  );

  const handleArchive = useCallback(
    (idea: ClientIdea) => {
      const next = !idea.is_archived;
      void update(idea.id, { is_archived: next });
      showToast({
        message: next ? "Archiviert" : "Wiederhergestellt",
        action: { label: "Rückgängig", onClick: () => void update(idea.id, { is_archived: !next }) },
      });
    },
    [update, showToast],
  );

  const handleDelete = useCallback(
    (idea: ClientIdea) => {
      remove(idea.id);
      showToast({
        message: "Gelöscht",
        duration: 5000,
        action: { label: "Rückgängig", onClick: () => undoRemove(idea.id) },
      });
    },
    [remove, undoRemove, showToast],
  );

  const handleTagClick = useCallback((tag: string) => {
    setActiveTag((prev) => (prev === tag ? null : tag));
  }, []);


  // ---------- Tastenkürzel ----------
  useEffect(() => {
    if (!active) return;
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const typing = isTypingTarget(e.target);

      if (e.key === "Escape") {
        if (helpOpen) {
          setHelpOpen(false);
          return;
        }
        if (e.target === searchRef.current || (!typing && (query || activeTag || statusFilter))) {
          setQuery("");
          setActiveTag(null);
          setStatusFilter(null);
          searchRef.current?.blur();
        }
        return;
      }
      if (typing) return;

      if (e.key === "/") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        if (view === "archive") setView("inbox");
        composerRef.current?.focus();
      } else if (e.key === "?") {
        e.preventDefault();
        setHelpOpen((o) => !o);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, helpOpen, query, activeTag, statusFilter, view]);

  const isFiltering = deferredQuery.trim() !== "" || activeTag !== null || statusFilter !== null;
  const showToastMessage = useCallback((message: string) => showToast({ message }), [showToast]);

  const renderCard = (idea: ClientIdea) => (
    <IdeaCard
      key={idea.id}
      idea={idea}
      now={now}
      today={today}
      mod={mod}
      online={online}
      activeTag={activeTag}
      onUpdate={handleUpdate}
      onArchive={handleArchive}
      onDelete={handleDelete}
      onTagClick={handleTagClick}
    />
  );

  return (
    <div className="min-h-dvh pb-[calc(var(--safe-bottom)+9rem)] md:pb-16">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-zinc-800/50 bg-bg/85 pt-[var(--safe-top)] backdrop-blur-xl">
        {headerTop}
        <div className="mx-auto flex h-14 max-w-2xl items-center gap-2 px-4">
          <button
            type="button"
            onClick={() => {
              setView("inbox");
              setActiveTag(null);
              setStatusFilter(null);
              setQuery("");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="flex shrink-0 items-center gap-2 rounded-lg pr-1 text-zinc-100"
            aria-label="Spark – Start"
          >
            <Logo className="size-5" />
            <span className="hidden text-sm font-semibold tracking-tight sm:inline">Spark</span>
            <span
              title={realtime === "live" ? "Live-Sync aktiv" : online ? "Verbinde …" : "Offline"}
              className={`size-1.5 rounded-full ${
                !online ? "bg-zinc-600" : realtime === "live" ? "bg-emerald-400/80" : "bg-amber-400/60"
              }`}
            />
          </button>

          <label className="relative ml-1 flex-1">
            <span className="sr-only">Suchen</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-600" />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Suchen"
              enterKeyHint="search"
              className="h-9 w-full rounded-lg border border-zinc-800/70 bg-card pl-9 pr-8 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-zinc-700 [&::-webkit-search-cancel-button]:hidden"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Suche leeren"
                className="absolute right-1.5 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-zinc-500 hover:text-zinc-200"
              >
                <X className="size-3.5" />
              </button>
            ) : (
              <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 font-mono text-[11px] text-zinc-600 md:block">
                /
              </kbd>
            )}
          </label>

          <div className="flex shrink-0 items-center">
            <button
              type="button"
              onClick={() => {
                setView((v) => (v === "archive" ? "inbox" : "archive"));
                setActiveTag(null);
                setStatusFilter(null);
              }}
              aria-pressed={view === "archive"}
              title={view === "archive" ? "Zurück zu Ideen" : "Archiv"}
              className={`flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm transition ${
                view === "archive"
                  ? "bg-zinc-800/80 text-zinc-100"
                  : "text-zinc-500 hover:bg-zinc-800/50 hover:text-zinc-200"
              }`}
            >
              {view === "archive" ? <Inbox className="size-4" /> : <Archive className="size-4" />}
              <span className="hidden sm:inline">{view === "archive" ? "Ideen" : "Archiv"}</span>
              {view === "inbox" && archivedCount > 0 && (
                <span className="text-xs tabular-nums text-zinc-600">{archivedCount}</span>
              )}
            </button>
            {headerActions}
            <ExportMenu getIdeas={getVisibleIdeas} onDone={showToastMessage} />
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label="Tastenkürzel"
              title="Tastenkürzel (?)"
              className="hidden size-9 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-zinc-800/50 hover:text-zinc-200 md:flex"
            >
              <Keyboard className="size-4" />
            </button>
            <button
              type="button"
              onClick={logout}
              aria-label="Abmelden"
              title="Abmelden"
              className="flex size-9 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-zinc-800/50 hover:text-zinc-200"
            >
              <LogOut className="size-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-6 px-4 pt-5 md:pt-6">
        {view === "inbox" && (
          <Composer
            ref={composerRef}
            onSubmit={handleCreate}
            enterToSend={enterToSend}
            onToggleMode={() => enterModeStore.set((v) => !v)}
            mod={mod}
            today={today}
            onError={showToastMessage}
          />
        )}

        {view === "archive" && (
          <div className="flex items-center gap-2 px-1 text-sm text-zinc-400">
            <Archive className="size-4 text-zinc-600" />
            Archiv
            <span className="tabular-nums text-zinc-600">{archivedCount}</span>
          </div>
        )}

        <FilterBar
          tags={tagCounts}
          activeTag={activeTag}
          onTag={setActiveTag}
          statusCounts={statusCounts}
          activeStatus={statusFilter}
          onStatus={setStatusFilter}
        />

        {filtered.length === 0 ? (
          <p className="py-16 text-center text-sm text-zinc-600">
            {isFiltering
              ? "Nichts gefunden."
              : view === "archive"
                ? "Archiv ist leer."
                : "Noch keine Ideen. Schreib einfach los."}
          </p>
        ) : (
          <div className="space-y-6">
            {pinned.length > 0 && <Section title="Angepinnt">{pinned.map(renderCard)}</Section>}
            {dueNow.length > 0 && <Section title="Fällig">{dueNow.map(renderCard)}</Section>}
            {rest.length > 0 && (
              <Section title={pinned.length > 0 || dueNow.length > 0 ? "Ideen" : undefined}>
                {rest.map(renderCard)}
              </Section>
            )}
          </div>
        )}
      </main>

      <Toast toast={toast} onDismiss={dismissToast} />
      <ShortcutsOverlay open={helpOpen} onClose={() => setHelpOpen(false)} mod={mod} />
    </div>
  );
}
