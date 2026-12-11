"use client";

import { useEffect } from "react";

export interface ToastData {
  id: number;
  message: string;
  action?: { label: string; onClick: () => void };
  duration?: number;
}

export default function Toast({
  toast,
  onDismiss,
}: {
  toast: ToastData | null;
  onDismiss: () => void;
}) {
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(onDismiss, toast.duration ?? 4000);
    return () => window.clearTimeout(t);
  }, [toast, onDismiss]);

  if (!toast) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--safe-bottom)+6.5rem)] z-50 flex justify-center px-4 md:bottom-6">
      <div
        key={toast.id}
        role="status"
        className="animate-toast-in pointer-events-auto flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/95 py-2 pl-4 pr-2 text-sm text-zinc-200 shadow-2xl shadow-black/50 backdrop-blur"
      >
        <span className="py-1">{toast.message}</span>
        {toast.action && (
          <button
            type="button"
            onClick={() => {
              toast.action?.onClick();
              onDismiss();
            }}
            className="rounded-lg px-2.5 py-1 font-medium text-amber-300 transition hover:bg-zinc-800"
          >
            {toast.action.label}
          </button>
        )}
      </div>
    </div>
  );
}
