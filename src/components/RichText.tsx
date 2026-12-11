"use client";

import { Fragment } from "react";
import { Check } from "lucide-react";
import { parseInline, parseLines } from "@/lib/richtext";

interface Props {
  content: string;
  activeTag: string | null;
  onTagClick: (tag: string) => void;
  onToggleCheck: (line: number) => void;
}

export function Inline({
  text,
  activeTag,
  onTagClick,
}: {
  text: string;
  activeTag: string | null;
  onTagClick: (tag: string) => void;
}) {
  return (
    <>
      {parseInline(text).map((t, i) => {
        switch (t.type) {
          case "code":
            return (
              <code
                key={i}
                className="rounded-md border border-zinc-800 bg-zinc-900 px-1.5 py-px font-mono text-[0.85em] text-zinc-300"
              >
                {t.value}
              </code>
            );
          case "url":
            return (
              <a
                key={i}
                href={t.href}
                target="_blank"
                rel="noopener noreferrer"
                className="break-all text-zinc-100 underline decoration-zinc-600 underline-offset-[3px] transition hover:decoration-zinc-300"
              >
                {t.value}
              </a>
            );
          case "tag":
            return (
              <button
                key={i}
                type="button"
                onClick={() => onTagClick(t.tag)}
                className={`rounded px-0.5 font-medium transition ${
                  activeTag === t.tag
                    ? "bg-amber-400/15 text-amber-300"
                    : "text-amber-200/70 hover:text-amber-200"
                }`}
              >
                {t.value}
              </button>
            );
          default:
            return <Fragment key={i}>{t.value}</Fragment>;
        }
      })}
    </>
  );
}

export default function RichText({ content, activeTag, onTagClick, onToggleCheck }: Props) {
  return (
    <div className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-zinc-200">
      {parseLines(content).map((l) =>
        l.type === "check" ? (
          <div key={l.line} className="flex items-start gap-2.5 py-0.5">
            <button
              type="button"
              role="checkbox"
              aria-checked={l.checked}
              onClick={() => onToggleCheck(l.line)}
              className={`mt-[3px] flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border transition ${
                l.checked
                  ? "border-amber-400/60 bg-amber-400/90 text-zinc-950"
                  : "border-zinc-700 bg-zinc-900 hover:border-zinc-500"
              }`}
            >
              {l.checked && <Check className="size-3" strokeWidth={3} />}
            </button>
            <span className={l.checked ? "text-zinc-500 line-through decoration-zinc-600" : undefined}>
              <Inline text={l.text} activeTag={activeTag} onTagClick={onTagClick} />
            </span>
          </div>
        ) : (
          <div key={l.line} className="min-h-[1.625em]">
            <Inline text={l.text} activeTag={activeTag} onTagClick={onTagClick} />
          </div>
        ),
      )}
    </div>
  );
}
