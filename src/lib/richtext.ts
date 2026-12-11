import { TAG_PATTERN, normalizeTag } from "./tags";

export type InlineToken =
  | { type: "text"; value: string }
  | { type: "code"; value: string }
  | { type: "url"; value: string; href: string }
  | { type: "tag"; value: string; tag: string };

export type LineToken =
  | { type: "check"; checked: boolean; text: string; line: number }
  | { type: "text"; text: string; line: number };

const CHECK_RE = /^(\s*)- \[( |x|X)\](?: (.*))?$/;
const CODE_RE = /`([^`\n]+)`/g;
const URL_SRC = "((?:https?:\\/\\/|www\\.)[^\\s<>\"'`]+)";

function trimUrl(raw: string): { url: string; rest: string } {
  let url = raw;
  // Satzzeichen am Ende abschneiden, unausgeglichene Klammern ebenfalls.
  for (;;) {
    const last = url.at(-1);
    if (!last) break;
    if (".,;:!?'\"".includes(last)) {
      url = url.slice(0, -1);
      continue;
    }
    if (last === ")" && (url.match(/\(/g)?.length ?? 0) < (url.match(/\)/g)?.length ?? 0)) {
      url = url.slice(0, -1);
      continue;
    }
    break;
  }
  return { url, rest: raw.slice(url.length) };
}

function pushText(out: InlineToken[], value: string) {
  if (!value) return;
  const prev = out.at(-1);
  if (prev?.type === "text") prev.value += value;
  else out.push({ type: "text", value });
}

function parseLinksAndTags(text: string, out: InlineToken[]) {
  const re = new RegExp(`${URL_SRC}|${TAG_PATTERN}`, "gu");
  let last = 0;
  for (const m of text.matchAll(re)) {
    const start = m.index ?? 0;
    pushText(out, text.slice(last, start));
    if (m[1]) {
      const { url, rest } = trimUrl(m[1]);
      const href = url.startsWith("www.") ? `https://${url}` : url;
      out.push({ type: "url", value: url, href });
      pushText(out, rest);
    } else {
      const prefix = m[2] ?? "";
      const tag = m[3] ?? "";
      pushText(out, prefix);
      out.push({ type: "tag", value: `#${tag}`, tag: normalizeTag(tag) });
    }
    last = start + m[0].length;
  }
  pushText(out, text.slice(last));
}

export function parseInline(text: string): InlineToken[] {
  const out: InlineToken[] = [];
  let last = 0;
  for (const m of text.matchAll(CODE_RE)) {
    const start = m.index ?? 0;
    parseLinksAndTags(text.slice(last, start), out);
    out.push({ type: "code", value: m[1] });
    last = start + m[0].length;
  }
  parseLinksAndTags(text.slice(last), out);
  return out;
}

export function parseLines(content: string): LineToken[] {
  return content.split("\n").map((raw, line) => {
    const m = CHECK_RE.exec(raw);
    if (m) return { type: "check", checked: m[2] !== " ", text: m[3] ?? "", line };
    return { type: "text", text: raw, line };
  });
}

/** Schaltet die Checkbox in Zeile `line` um und gibt den neuen Inhalt zurück. */
export function toggleCheckLine(content: string, line: number): string {
  const lines = content.split("\n");
  const raw = lines[line];
  if (raw === undefined) return content;
  const m = CHECK_RE.exec(raw);
  if (!m) return content;
  const next = m[2] === " " ? "x" : " ";
  lines[line] = `${m[1]}- [${next}]${m[3] !== undefined ? ` ${m[3]}` : ""}`;
  return lines.join("\n");
}
