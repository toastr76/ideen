import type { Status } from "./status";
import type { Assignee, Priority, Recurrence, Role } from "./tasks";

export interface Subnote {
  id: string;
  text: string;
  done: boolean;
  created_at: string;
}

export interface Idea {
  id: string;
  content: string;
  tags: string[];
  is_pinned: boolean;
  is_archived: boolean;
  subnotes: Subnote[];
  status: Status | null;
  /** YYYY-MM-DD */
  due_date: string | null;
  created_at: string;
  updated_at: string;
}

/** Client-seitige Idee: kann lokal ausstehend (offline) sein. */
export interface ClientIdea extends Idea {
  pending?: boolean;
}

export type IdeaPatch = Partial<
  Pick<Idea, "content" | "is_pinned" | "is_archived" | "subnotes" | "status" | "due_date">
>;

/** Optionale Felder beim Erstellen. */
export type IdeaExtras = Partial<Pick<Idea, "status" | "due_date">>;

/** Füllt Felder auf, die ältere Zeilen / Queue-Einträge evtl. nicht haben. */
export function normalizeIdea<T extends Partial<Idea> & { id: string }>(raw: T): T & Idea {
  return {
    ...raw,
    content: raw.content ?? "",
    tags: raw.tags ?? [],
    is_pinned: raw.is_pinned ?? false,
    is_archived: raw.is_archived ?? false,
    subnotes: Array.isArray(raw.subnotes) ? raw.subnotes : [],
    status: raw.status ?? null,
    due_date: raw.due_date ?? null,
    created_at: raw.created_at ?? new Date(0).toISOString(),
    updated_at: raw.updated_at ?? raw.created_at ?? new Date(0).toISOString(),
  };
}

// ---------- Aufgaben ----------

export interface Task {
  id: string;
  title: string;
  priority: Priority;
  created_by: Role;
  assigned_to: Assignee;
  subnotes: Subnote[];
  /** YYYY-MM-DD */
  due_date: string | null;
  is_done: boolean;
  done_at: string | null;
  recurrence: Recurrence | null;
  estimated_minutes: number | null;
  recurrence_spawned: boolean;
  created_at: string;
  updated_at: string;
}

export interface ClientTask extends Task {
  pending?: boolean;
}

export type TaskPatch = Partial<
  Pick<
    Task,
    "title" | "priority" | "assigned_to" | "subnotes" | "due_date" | "is_done" | "recurrence" | "estimated_minutes"
  >
> & {
  /** Nur zum Rückgängigmachen eines Abhakens: erlaubt eine erneute Folge-Runde. */
  recurrence_spawned?: false;
};

export type TaskInput = Pick<Task, "title" | "priority" | "assigned_to"> &
  Partial<Pick<Task, "due_date" | "recurrence" | "estimated_minutes">>;

export function normalizeTask<T extends Partial<Task> & { id: string }>(raw: T): T & Task {
  return {
    ...raw,
    title: raw.title ?? "",
    priority: raw.priority ?? "normal",
    created_by: raw.created_by ?? "owner",
    assigned_to: raw.assigned_to ?? "both",
    subnotes: Array.isArray(raw.subnotes) ? raw.subnotes : [],
    due_date: raw.due_date ?? null,
    is_done: raw.is_done ?? false,
    done_at: raw.done_at ?? null,
    recurrence: raw.recurrence ?? null,
    estimated_minutes: raw.estimated_minutes ?? null,
    recurrence_spawned: raw.recurrence_spawned ?? false,
    created_at: raw.created_at ?? new Date(0).toISOString(),
    updated_at: raw.updated_at ?? raw.created_at ?? new Date(0).toISOString(),
  };
}
