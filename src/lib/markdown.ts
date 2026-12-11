import { formatNumericDate, toISODate } from "./dates";
import { STATUS_META } from "./status";
import type { Idea } from "./types";

function subnoteLines(idea: Idea): string {
  return idea.subnotes.map((s) => `- [${s.done ? "x" : " "}] ${s.text.replace(/\n+/g, " ")}`).join("\n");
}

/** Für den Kopieren-Button: Haupttext + Unterpunkte als Checkliste. */
export function ideaToMarkdown(idea: Idea): string {
  const subs = subnoteLines(idea);
  return subs ? `${idea.content.trim()}\n\n${subs}` : idea.content.trim();
}

function metaLine(idea: Idea): string {
  const parts: string[] = [];
  if (idea.status) {
    const m = STATUS_META[idea.status];
    parts.push(`${m.emoji} ${m.label}`);
  }
  if (idea.is_pinned) parts.push("📌 Angepinnt");
  if (idea.due_date) parts.push(`📅 Fällig: ${formatNumericDate(idea.due_date)}`);
  if (idea.tags.length) parts.push(idea.tags.map((t) => `#${t}`).join(" "));
  parts.push(`Erstellt: ${formatNumericDate(toISODate(new Date(idea.created_at)))}`);
  if (idea.is_archived) parts.push("Archiviert");
  return `*${parts.join(" · ")}*`;
}

/** Vollständiger Export inkl. Metadaten. */
export function ideasToMarkdown(ideas: Idea[], exportedAt: Date): string {
  const date = new Intl.DateTimeFormat("de-DE", { dateStyle: "long", timeStyle: "short" }).format(exportedAt);
  const head = `# Spark – Export\n\n*${date} · ${ideas.length} ${ideas.length === 1 ? "Idee" : "Ideen"}*`;
  const body = ideas.map((idea) => {
    const subs = subnoteLines(idea);
    return [idea.content.trim(), subs, metaLine(idea)].filter(Boolean).join("\n\n");
  });
  return [head, ...body].join("\n\n---\n\n") + "\n";
}
