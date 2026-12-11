"use client";

import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

/** Mac/iOS → ⌘, sonst Ctrl. */
export function useIsMac(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => /Mac|iPhone|iPad|iPod/i.test(navigator.userAgent),
    () => true,
  );
}

/** Online-Status des Geräts. */
export function useOnline(): boolean {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener("online", cb);
      window.addEventListener("offline", cb);
      return () => {
        window.removeEventListener("online", cb);
        window.removeEventListener("offline", cb);
      };
    },
    () => navigator.onLine,
    () => true,
  );
}

const TICK = 30_000;
const tickNow = () => Math.floor(Date.now() / TICK) * TICK;

/** Uhr mit 30-s-Auflösung für relative Zeitangaben. */
export function useNow(): number {
  return useSyncExternalStore(
    (cb) => {
      const id = window.setInterval(cb, TICK);
      document.addEventListener("visibilitychange", cb);
      return () => {
        window.clearInterval(id);
        document.removeEventListener("visibilitychange", cb);
      };
    },
    tickNow,
    tickNow,
  );
}

function subscribeClock(cb: () => void) {
  const id = window.setInterval(cb, TICK);
  document.addEventListener("visibilitychange", cb);
  return () => {
    window.clearInterval(id);
    document.removeEventListener("visibilitychange", cb);
  };
}

const localToday = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/**
 * Heutiges Datum in der Zeitzone des Geräts (YYYY-MM-DD).
 * Server/Hydration: "" – der Server kennt die Zeitzone des Clients nicht.
 */
export function useToday(): string {
  return useSyncExternalStore(subscribeClock, localToday, () => "");
}
