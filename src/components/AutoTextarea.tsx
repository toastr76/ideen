"use client";

import { useLayoutEffect, useRef, type Ref, type TextareaHTMLAttributes } from "react";

type Props = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  value: string;
  maxHeight?: number;
  ref?: Ref<HTMLTextAreaElement>;
};

/** Textarea, die automatisch mit dem Inhalt mitwächst. */
export default function AutoTextarea({ value, maxHeight = 480, ref, style, ...rest }: Props) {
  const inner = useRef<HTMLTextAreaElement | null>(null);

  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    el.style.height = "auto";
    const h = Math.min(el.scrollHeight, maxHeight);
    el.style.height = `${h}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? "auto" : "hidden";
  }, [value, maxHeight]);

  return (
    <textarea
      {...rest}
      value={value}
      rows={rest.rows ?? 1}
      style={{ resize: "none", ...style }}
      ref={(el) => {
        inner.current = el;
        if (typeof ref === "function") ref(el);
        else if (ref) ref.current = el;
      }}
    />
  );
}
