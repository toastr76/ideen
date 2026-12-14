"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { api, HttpError, isNetworkError } from "@/lib/api-client";
import { createLocalStore, type LocalStore } from "@/lib/local-store";
import { uuid } from "@/lib/client-utils";
import { toISODate } from "@/lib/dates";
import type { Role } from "@/lib/tasks";
import { normalizeTask, type ClientTask, type Task, type TaskInput, type TaskPatch } from "@/lib/types";
import { useRealtimeSync } from "./useRealtimeSync";

/**
 * Noch nicht vom Server bestätigte neue Aufgaben (überlebt Reloads & Offline-Phasen).
 * Pro Rolle getrennt: Loggt sich auf demselben Gerät die andere Person ein, wird nichts vermischt.
 */
const pendingStores: Record<Role, LocalStore<ClientTask[]>> = {
  owner: createLocalStore<ClientTask[]>("spark:pending-tasks:owner", []),
  partner: createLocalStore<ClientTask[]>("spark:pending-tasks:partner", []),
};

const DELETE_DELAY = 5000;

interface Options {
  onError?: (message: string) => void;
  onUnauthorized?: () => void;
}

interface PatchResult {
  task: Task;
  spawnedTask: Task | null;
}

function upsertTask(list: Task[], task: Task): Task[] {
  const i = list.findIndex((x) => x.id === task.id);
  if (i === -1) return [task, ...list];
  const next = list.slice();
  next[i] = task;
  return next;
}

export function useTasks(initialTasks: Task[], role: Role, options: Options = {}) {
  const pendingStore = pendingStores[role];
  const [serverTasks, setServerTasks] = useState<Task[]>(() => initialTasks.map(normalizeTask));
  const [hiddenIds, setHiddenIds] = useState<ReadonlySet<string>>(() => new Set());
  const pending = useSyncExternalStore(pendingStore.subscribe, pendingStore.get, pendingStore.getServer);

  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });

  const mutationSeq = useRef(0);
  const inflight = useRef(0);
  const flushing = useRef(false);
  const deleteTimers = useRef(new Map<string, number>());
  const refreshTimer = useRef<number | null>(null);
  const latestPatch = useRef(new Map<string, number>());

  const reportError = useCallback((e: unknown) => {
    if (e instanceof HttpError && e.status === 401) {
      optionsRef.current.onUnauthorized?.();
      return;
    }
    const msg = e instanceof Error ? e.message : "Unbekannter Fehler";
    optionsRef.current.onError?.(isNetworkError(e) ? "Keine Verbindung" : msg);
  }, []);

  // ---------- Laden ----------
  const refresh = useCallback(async () => {
    const seq = mutationSeq.current;
    try {
      const { tasks } = await api<{ tasks: Task[] }>("/api/tasks");
      if (seq !== mutationSeq.current || inflight.current > 0) return;
      setServerTasks(tasks.map(normalizeTask));
    } catch (e) {
      if (e instanceof HttpError && e.status === 401) optionsRef.current.onUnauthorized?.();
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

  const { realtime, broadcast } = useRealtimeSync(
    "tasks",
    () => scheduleRefresh(),
    () => optionsRef.current.onUnauthorized?.(),
  );

  // ---------- Offline-Queue senden ----------
  const flush = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    try {
      for (;;) {
        const item = pendingStore.get().at(-1);
        if (!item) break;
        inflight.current++;
        mutationSeq.current++;
        try {
          const { task } = await api<{ task: Task }>("/api/tasks", {
            method: "POST",
            body: JSON.stringify({
              id: item.id,
              title: item.title,
              priority: item.priority,
              assigned_to: item.assigned_to,
              subnotes: item.subnotes ?? [],
              due_date: item.due_date ?? null,
              is_done: item.is_done ?? false,
              recurrence: item.recurrence ?? null,
              estimated_minutes: item.estimated_minutes ?? null,
              created_at: item.created_at,
            }),
          });
          setServerTasks((prev) => upsertTask(prev, normalizeTask(task)));
          pendingStore.set((list) => list.filter((p) => p.id !== item.id));
          broadcast();
        } catch (e) {
          if (isNetworkError(e) || (e instanceof HttpError && e.status >= 500)) {
            pendingStore.set((list) => list.map((p) => (p.pending ? p : { ...p, pending: true })));
            break;
          }
          if (e instanceof HttpError && e.status === 401) {
            optionsRef.current.onUnauthorized?.();
            break;
          }
          pendingStore.set((list) => list.filter((p) => p.id !== item.id));
          reportError(e);
        } finally {
          inflight.current--;
        }
      }
    } finally {
      flushing.current = false;
    }
  }, [broadcast, reportError, pendingStore]);

  // ---------- Mutationen ----------
  const create = useCallback(
    (input: TaskInput) => {
      const title = input.title.trim();
      if (!title) return;
      const now = new Date().toISOString();
      const task: ClientTask = {
        id: uuid(),
        title,
        priority: input.priority,
        created_by: role,
        assigned_to: input.assigned_to,
        subnotes: [],
        due_date: input.due_date ?? null,
        is_done: false,
        done_at: null,
        recurrence: input.recurrence ?? null,
        estimated_minutes: input.estimated_minutes ?? null,
        recurrence_spawned: false,
        created_at: now,
        updated_at: now,
        pending: !navigator.onLine,
      };
      pendingStore.set((list) => [task, ...list]);
      void flush();
    },
    [flush, role, pendingStore],
  );

  /**
   * Ändert eine Aufgabe optimistisch. Liefert (falls vom Server erzeugt) die nächste Runde
   * einer wiederkehrenden Aufgabe zurück.
   */
  const update = useCallback(
    async (id: string, patch: TaskPatch): Promise<{ spawnedTask: Task | null } | null> => {
      const local: Partial<Task> = { ...patch };
      if (patch.title !== undefined) {
        local.title = patch.title.trim();
        if (!local.title) return null;
      }
      if (patch.is_done === true) local.done_at = new Date().toISOString();
      else if (patch.is_done === false) local.done_at = null;

      if (pendingStore.get().some((p) => p.id === id)) {
        pendingStore.set((list) => list.map((p) => (p.id === id ? { ...p, ...local } : p)));
        void flush();
        return { spawnedTask: null };
      }

      const seq = ++mutationSeq.current;
      latestPatch.current.set(id, seq);
      inflight.current++;
      setServerTasks((prev) => prev.map((x) => (x.id === id ? { ...x, ...local } : x)));
      try {
        const body: Record<string, unknown> = { ...patch };
        // Lokales Datum als Basis für die nächste Runde (Server läuft in UTC).
        if (patch.is_done === true) body.today = toISODate(new Date());
        const { task, spawnedTask } = await api<PatchResult>(`/api/tasks/${id}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });
        if (latestPatch.current.get(id) === seq) {
          latestPatch.current.delete(id);
          setServerTasks((prev) => prev.map((x) => (x.id === id ? normalizeTask(task) : x)));
        }
        const spawned = spawnedTask ? normalizeTask(spawnedTask) : null;
        if (spawned) setServerTasks((prev) => upsertTask(prev, spawned));
        broadcast();
        inflight.current--;
        return { spawnedTask: spawned };
      } catch (e) {
        reportError(e);
        inflight.current--;
        mutationSeq.current++;
        void refresh();
        return null;
      }
    },
    [broadcast, flush, refresh, reportError, pendingStore],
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
          await api(`/api/tasks/${id}`, { method: "DELETE", keepalive });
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
      setServerTasks((prev) => prev.filter((x) => x.id !== id));
      setHiddenIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    },
    [broadcast, reportError, pendingStore],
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

  /** Sofort löschen (ohne Undo-Frist), z. B. beim Rückgängigmachen einer neuen Runde. */
  const removeNow = useCallback(
    (id: string) => {
      setHiddenIds((prev) => new Set(prev).add(id));
      void commitDelete(id);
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
  useEffect(() => {
    void flush();
  }, [flush]);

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

  useEffect(
    () => () => {
      if (refreshTimer.current !== null) window.clearTimeout(refreshTimer.current);
    },
    [],
  );

  const tasks = useMemo<ClientTask[]>(() => {
    const serverIds = new Set(serverTasks.map((t) => t.id));
    return [...pending.filter((p) => !serverIds.has(p.id)).map(normalizeTask), ...serverTasks].filter(
      (t) => !hiddenIds.has(t.id),
    );
  }, [serverTasks, pending, hiddenIds]);

  return { tasks, realtime, create, update, remove, removeNow, undoRemove, refresh };
}
