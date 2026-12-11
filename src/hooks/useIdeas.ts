"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createClient, type RealtimeChannel, type SupabaseClient } from "@supabase/supabase-js";
import { createLocalStore } from "@/lib/local-store";
import { extractTags } from "@/lib/tags";
import { uuid } from "@/lib/client-utils";
import { normalizeIdea, type ClientIdea, type Idea, type IdeaExtras, type IdeaPatch } from "@/lib/types";

/** Noch nicht vom Server bestätigte neue Ideen (überlebt Reloads & Offline-Phasen). */
const pendingStore = createLocalStore<ClientIdea[]>("spark:pending", []);

const DELETE_DELAY = 5000;
const SYNC_EVENT = "sync";

interface Options {
  onError?: (message: string) => void;
  onUnauthorized?: () => void;
}

class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
    cache: "no-store",
  });
  if (!res.ok) {
    let msg = `Fehler ${res.status}`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) msg = body.error;
    } catch {
      // ignore
    }
    throw new HttpError(res.status, msg);
  }
  return (await res.json()) as T;
}

/** Netzwerkfehler (offline, DNS, abgebrochen) statt HTTP-Fehler. */
const isNetworkError = (e: unknown) => !(e instanceof HttpError);

function upsertIdea(list: Idea[], idea: Idea): Idea[] {
  const i = list.findIndex((x) => x.id === idea.id);
  if (i === -1) return [idea, ...list];
  const next = list.slice();
  next[i] = idea;
  return next;
}

export function useIdeas(initialIdeas: Idea[], options: Options = {}) {
  const [serverIdeas, setServerIdeas] = useState<Idea[]>(() => initialIdeas.map(normalizeIdea));
  const [hiddenIds, setHiddenIds] = useState<ReadonlySet<string>>(() => new Set());
  const [realtime, setRealtime] = useState<"off" | "connecting" | "live">("off");
  const pending = useSyncExternalStore(pendingStore.subscribe, pendingStore.get, pendingStore.getServer);

  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  const channelRef = useRef<RealtimeChannel | null>(null);
  const mutationSeq = useRef(0);
  const inflight = useRef(0);
  const flushing = useRef(false);
  const deleteTimers = useRef(new Map<string, number>());
  const refreshTimer = useRef<number | null>(null);
  /** Letzte PATCH-Sequenz je Idee: ältere Antworten überschreiben keine neueren lokalen Änderungen. */
  const latestPatch = useRef(new Map<string, number>());

  const reportError = useCallback((e: unknown) => {
    if (e instanceof HttpError && e.status === 401) {
      optionsRef.current.onUnauthorized?.();
      return;
    }
    const msg = e instanceof Error ? e.message : "Unbekannter Fehler";
    optionsRef.current.onError?.(isNetworkError(e) ? "Keine Verbindung" : msg);
  }, []);

  const broadcast = useCallback(() => {
    const ch = channelRef.current;
    if (!ch) return;
    void ch
      .send({ type: "broadcast", event: SYNC_EVENT, payload: { t: Date.now() } })
      .catch(() => {});
  }, []);

  // ---------- Laden ----------
  const refresh = useCallback(async () => {
    const seq = mutationSeq.current;
    try {
      const { ideas } = await api<{ ideas: Idea[] }>("/api/ideas");
      // Während laufender Mutationen keine veralteten Daten übernehmen.
      if (seq !== mutationSeq.current || inflight.current > 0) return;
      setServerIdeas(ideas.map(normalizeIdea));
    } catch (e) {
      if (e instanceof HttpError && e.status === 401) optionsRef.current.onUnauthorized?.();
      // Netzwerkfehler beim Hintergrund-Refresh still ignorieren.
    }
  }, []);

  const scheduleRefresh = useCallback(
    (delay = 120) => {
      if (refreshTimer.current !== null) window.clearTimeout(refreshTimer.current);
      refreshTimer.current = window.setTimeout(() => {
        refreshTimer.current = null;
        void refresh();
      }, delay);
    },
    [refresh],
  );

  // ---------- Offline-Queue senden ----------
  const flush = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    try {
      for (;;) {
        // Älteste zuerst senden (Liste ist neueste-zuerst).
        const item = pendingStore.get().at(-1);
        if (!item) break;
        inflight.current++;
        mutationSeq.current++;
        try {
          const { idea } = await api<{ idea: Idea }>("/api/ideas", {
            method: "POST",
            body: JSON.stringify({
              id: item.id,
              content: item.content,
              created_at: item.created_at,
              is_pinned: item.is_pinned,
              is_archived: item.is_archived,
              subnotes: item.subnotes ?? [],
              status: item.status ?? null,
              due_date: item.due_date ?? null,
            }),
          });
          setServerIdeas((prev) => upsertIdea(prev, normalizeIdea(idea)));
          pendingStore.set((list) => list.filter((p) => p.id !== item.id));
          broadcast();
        } catch (e) {
          if (isNetworkError(e) || (e instanceof HttpError && e.status >= 500)) {
            // Später erneut versuchen – Markierung „offline“ setzen.
            pendingStore.set((list) => list.map((p) => (p.pending ? p : { ...p, pending: true })));
            break;
          }
          if (e instanceof HttpError && e.status === 401) {
            optionsRef.current.onUnauthorized?.();
            break;
          }
          // Ungültig (4xx) → verwerfen, sonst blockiert die Queue.
          pendingStore.set((list) => list.filter((p) => p.id !== item.id));
          reportError(e);
        } finally {
          inflight.current--;
        }
      }
    } finally {
      flushing.current = false;
    }
  }, [broadcast, reportError]);

  // ---------- Mutationen ----------
  const create = useCallback(
    (content: string, extras: IdeaExtras = {}) => {
      const text = content.trim();
      if (!text) return;
      const now = new Date().toISOString();
      const idea: ClientIdea = {
        id: uuid(),
        content: text,
        tags: extractTags(text),
        is_pinned: false,
        is_archived: false,
        subnotes: [],
        status: extras.status ?? null,
        due_date: extras.due_date ?? null,
        created_at: now,
        updated_at: now,
        pending: !navigator.onLine,
      };
      pendingStore.set((list) => [idea, ...list]);
      void flush();
    },
    [flush],
  );

  const update = useCallback(
    async (id: string, patch: IdeaPatch) => {
      const local: Partial<Idea> = { ...patch };
      if (patch.content !== undefined) {
        local.content = patch.content.trim();
        local.tags = extractTags(local.content);
        if (!local.content) return;
      }

      // Noch nicht synchronisiert → nur lokal in der Queue ändern.
      if (pendingStore.get().some((p) => p.id === id)) {
        pendingStore.set((list) => list.map((p) => (p.id === id ? { ...p, ...local } : p)));
        void flush();
        return;
      }

      const seq = ++mutationSeq.current;
      latestPatch.current.set(id, seq);
      inflight.current++;
      setServerIdeas((prev) => prev.map((x) => (x.id === id ? { ...x, ...local } : x)));
      try {
        const { idea } = await api<{ idea: Idea }>(`/api/ideas/${id}`, {
          method: "PATCH",
          body: JSON.stringify(patch),
        });
        if (latestPatch.current.get(id) === seq) {
          latestPatch.current.delete(id);
          setServerIdeas((prev) => prev.map((x) => (x.id === id ? normalizeIdea(idea) : x)));
        }
        broadcast();
      } catch (e) {
        reportError(e);
        inflight.current--;
        mutationSeq.current++;
        void refresh();
        return;
      }
      inflight.current--;
    },
    [broadcast, flush, refresh, reportError],
  );

  const commitDelete = useCallback(
    async (id: string, keepalive = false) => {
      deleteTimers.current.delete(id);
      if (pendingStore.get().some((p) => p.id === id)) {
        pendingStore.set((list) => list.filter((p) => p.id !== id));
      } else {
        mutationSeq.current++;
        inflight.current++;
        try {
          await api(`/api/ideas/${id}`, { method: "DELETE", keepalive });
          broadcast();
        } catch (e) {
          reportError(e);
          setHiddenIds((prev) => {
            const next = new Set(prev);
            next.delete(id);
            return next;
          });
          inflight.current--;
          return;
        }
        inflight.current--;
      }
      setServerIdeas((prev) => prev.filter((x) => x.id !== id));
      setHiddenIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    },
    [broadcast, reportError],
  );

  /** Blendet sofort aus und löscht nach kurzer Undo-Frist endgültig. */
  const remove = useCallback(
    (id: string) => {
      setHiddenIds((prev) => new Set(prev).add(id));
      const timer = window.setTimeout(() => void commitDelete(id), DELETE_DELAY);
      deleteTimers.current.set(id, timer);
    },
    [commitDelete],
  );

  const undoRemove = useCallback((id: string) => {
    const timer = deleteTimers.current.get(id);
    if (timer !== undefined) window.clearTimeout(timer);
    deleteTimers.current.delete(id);
    setHiddenIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }, []);

  // ---------- Effekte ----------

  // Initial: Queue senden + frischen Stand holen.
  useEffect(() => {
    void flush();
  }, [flush]);

  // Fokus / Standby-Rückkehr / Netz zurück → synchronisieren.
  useEffect(() => {
    const onWake = () => {
      if (document.visibilityState !== "visible") return;
      void flush();
      scheduleRefresh();
    };
    const onOnline = () => {
      void flush();
      scheduleRefresh(0);
    };
    window.addEventListener("focus", onWake);
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("online", onOnline);
    window.addEventListener("pageshow", onWake);
    return () => {
      window.removeEventListener("focus", onWake);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("pageshow", onWake);
    };
  }, [flush, scheduleRefresh]);

  // Beim Verlassen ausstehende Löschungen sofort ausführen.
  useEffect(() => {
    const timers = deleteTimers.current;
    const onHide = () => {
      for (const [id, timer] of timers) {
        window.clearTimeout(timer);
        void commitDelete(id, true);
      }
    };
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [commitDelete]);

  // Supabase Realtime Broadcast über geheimen Channel.
  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anon) return;

    let cancelled = false;
    let client: SupabaseClient | null = null;
    let channel: RealtimeChannel | null = null;

    (async () => {
      try {
        const me = await api<{ channel: string }>("/api/auth/me");
        if (cancelled) return;
        setRealtime("connecting");
        client = createClient(url, anon, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        channel = client
          .channel(me.channel, { config: { broadcast: { self: false, ack: false } } })
          .on("broadcast", { event: SYNC_EVENT }, () => scheduleRefresh())
          .subscribe((status) => {
            if (cancelled) return;
            if (status === "SUBSCRIBED") {
              setRealtime("live");
              // Verpasste Änderungen während Verbindungsabbruch nachholen.
              scheduleRefresh();
            } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
              setRealtime("connecting");
            }
          });
        channelRef.current = channel;
      } catch (e) {
        if (e instanceof HttpError && e.status === 401) optionsRef.current.onUnauthorized?.();
      }
    })();

    return () => {
      cancelled = true;
      channelRef.current = null;
      if (client && channel) void client.removeChannel(channel);
    };
  }, [scheduleRefresh]);

  useEffect(
    () => () => {
      if (refreshTimer.current !== null) window.clearTimeout(refreshTimer.current);
    },
    [],
  );

  const ideas = useMemo<ClientIdea[]>(() => {
    const serverIds = new Set(serverIdeas.map((i) => i.id));
    const merged: ClientIdea[] = [
      ...pending.filter((p) => !serverIds.has(p.id)).map(normalizeIdea),
      ...serverIdeas,
    ];
    return merged
      .filter((i) => !hiddenIds.has(i.id))
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  }, [serverIdeas, pending, hiddenIds]);

  return { ideas, realtime, create, update, remove, undoRemove, refresh };
}
