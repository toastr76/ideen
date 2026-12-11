// #tags: Buchstaben (inkl. Umlaute), Zahlen, Bindestrich, Unterstrich.
// Vor dem # darf kein Wortzeichen / Slash / & stehen (keine URL-Anker, keine HTML-Entities).
export const TAG_PATTERN = "(^|[^\\p{L}\\p{N}_&/#])#([\\p{L}\\p{N}][\\p{L}\\p{N}_-]*)";

export function tagRegex(): RegExp {
  return new RegExp(TAG_PATTERN, "gu");
}

export function normalizeTag(tag: string): string {
  return tag.replace(/[-_]+$/u, "").toLocaleLowerCase("de-DE");
}

export function extractTags(content: string): string[] {
  const out = new Set<string>();
  // Code-Spans ignorieren
  const text = content.replace(/`[^`\n]*`/g, " ");
  for (const m of text.matchAll(tagRegex())) {
    const t = normalizeTag(m[2]);
    if (t) out.add(t);
  }
  return [...out];
}
