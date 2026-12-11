import type { Status } from "./status";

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
