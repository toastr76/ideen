"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";

/** Schließt bei Klick/Tap außerhalb von `ref` und bei Esc (ohne dass Esc weiter durchgereicht wird). */
export function useDismiss(
  ref: RefObject<HTMLElement | null>,
  open: boolean,
  onClose: () => void,
) {
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      e.preventDefault();
      onClose();
    };
    document.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [ref, open, onClose]);
}

/**
 * Absolut positioniertes Panel – Eltern-Element muss `relative` sein.
 * `autoFlip`: öffnet nach oben, wenn unten (bis zur fixierten Eingabeleiste) kein Platz ist.
 */
export function PopoverPanel({
  children,
  className = "",
  label,
  autoFlip = true,
}: {
  children: ReactNode;
  className?: string;
  label: string;
  autoFlip?: boolean;
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!autoFlip || !el) return;
    const rect = el.getBoundingClientRect();
    let limit = window.visualViewport?.height ?? window.innerHeight;
    const dock = document.querySelector<HTMLElement>("[data-composer-dock]");
    if (dock && getComputedStyle(dock).position === "fixed") {
      limit = Math.min(limit, dock.getBoundingClientRect().top);
    }
    const anchorTop = el.offsetParent?.getBoundingClientRect().top ?? 0;
    if (rect.bottom > limit - 8 && anchorTop - rect.height > 64) {
      el.style.top = "auto";
      el.style.bottom = "100%";
      el.style.marginTop = "0";
      el.style.marginBottom = "4px";
    }
  }, [autoFlip]);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={label}
      className={`animate-pop-in absolute z-40 rounded-xl border border-zinc-800 bg-zinc-900/95 p-1.5 shadow-2xl shadow-black/60 backdrop-blur-xl ${className}`}
    >
      {children}
    </div>
  );
}

export function MenuItem({
  icon,
  children,
  onClick,
  danger,
  hint,
}: {
  icon?: ReactNode;
  children: ReactNode;
  onClick: () => void;
  danger?: boolean;
  hint?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm transition md:h-8 ${
        danger
          ? "text-red-400 hover:bg-red-500/10"
          : "text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100"
      }`}
    >
      {icon && <span className="flex size-4 shrink-0 items-center justify-center opacity-80">{icon}</span>}
      <span className="flex-1 truncate">{children}</span>
      {hint && <span className="text-xs text-zinc-500">{hint}</span>}
    </button>
  );
}
