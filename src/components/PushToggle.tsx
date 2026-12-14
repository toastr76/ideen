"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, BellOff, BellRing, LoaderCircle, Send, Share } from "lucide-react";
import {
  disablePush,
  enablePush,
  getSubscription,
  isIOS,
  isStandalone,
  pushConfigured,
  pushSupported,
  sendTestPush,
  syncSubscription,
} from "@/lib/push-client";
import { MenuItem, PopoverPanel, useDismiss } from "./Popover";

type State = "loading" | "ios-browser" | "unsupported" | "unconfigured" | "denied" | "off" | "on";

export default function PushToggle({ onMessage }: { onMessage: (message: string) => void }) {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(ref, open, close);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let next: State;
      if (isIOS() && !isStandalone()) next = "ios-browser";
      else if (!pushSupported()) next = "unsupported";
      else if (!pushConfigured()) next = "unconfigured";
      else if (Notification.permission === "denied") next = "denied";
      else {
        const sub = await getSubscription().catch(() => null);
        next = sub && Notification.permission === "granted" ? "on" : "off";
        // Server-Stand auffrischen (z. B. nach Login mit anderer Rolle).
        if (sub && next === "on") void syncSubscription(sub).catch(() => {});
      }
      if (!cancelled) setState(next);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function enable() {
    setBusy(true);
    try {
      const sub = await enablePush();
      setState("on");
      await sendTestPush(sub, true).catch(() => {});
      onMessage("Push-Benachrichtigungen sind aktiv");
    } catch (e) {
      if (typeof Notification !== "undefined" && Notification.permission === "denied") setState("denied");
      onMessage(e instanceof Error ? e.message : "Aktivieren fehlgeschlagen");
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setOpen(false);
    setBusy(true);
    try {
      const sub = await getSubscription();
      if (!sub) {
        setState("off");
        throw new Error("Gerät nicht registriert – bitte neu aktivieren.");
      }
      await sendTestPush(sub);
      onMessage("Test-Push gesendet");
    } catch (e) {
      onMessage(e instanceof Error ? e.message : "Test fehlgeschlagen");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setOpen(false);
    setBusy(true);
    await disablePush().catch(() => {});
    setState("off");
    setBusy(false);
    onMessage("Benachrichtigungen deaktiviert");
  }

  function onClick() {
    if (busy || state === "loading") return;
    if (state === "off") void enable();
    else setOpen((o) => !o);
  }

  const on = state === "on";
  const Icon = busy ? LoaderCircle : on ? BellRing : state === "denied" || state === "unsupported" ? BellOff : Bell;
  const hint: Partial<Record<State, string>> = {
    "ios-browser": "Auf dem iPhone zuerst über Teilen → „Zum Home-Bildschirm“ installieren, dann hier aktivieren.",
    unsupported: "Dieser Browser unterstützt keine Push-Benachrichtigungen.",
    unconfigured: "Push ist auf dem Server noch nicht eingerichtet (VAPID-Keys fehlen).",
    denied: "Benachrichtigungen sind blockiert. Bitte in den Browser- bzw. System-Einstellungen für Spark erlauben.",
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={onClick}
        aria-label={on ? "Benachrichtigungen (aktiv)" : "Benachrichtigungen aktivieren"}
        title={on ? "Benachrichtigungen aktiv" : "Benachrichtigungen aktivieren"}
        aria-pressed={on}
        className={`flex size-9 items-center justify-center rounded-lg transition ${
          on
            ? "text-[#30D158] hover:bg-[#30D158]/10"
            : "text-zinc-500 hover:bg-zinc-800/50 hover:text-zinc-200"
        } ${state === "loading" ? "opacity-0" : ""}`}
      >
        <Icon className={`size-4 ${busy ? "animate-spin" : ""}`} />
      </button>

      {open && (
        <PopoverPanel label="Benachrichtigungen" className="right-0 top-full mt-1 w-64">
          {on ? (
            <>
              <div className="px-2.5 pb-1.5 pt-1 text-xs text-zinc-500">Push ist auf diesem Gerät aktiv.</div>
              <MenuItem icon={<Send className="size-4" />} onClick={() => void test()}>
                Test-Push senden
              </MenuItem>
              <div className="my-1 h-px bg-zinc-800" />
              <MenuItem icon={<BellOff className="size-4" />} danger onClick={() => void disable()}>
                Benachrichtigungen deaktivieren
              </MenuItem>
            </>
          ) : (
            <p className="flex gap-2.5 px-2 py-1.5 text-sm leading-snug text-zinc-300">
              {state === "ios-browser" && <Share className="mt-0.5 size-4 shrink-0 text-[#0A84FF]" />}
              {hint[state] ?? "Benachrichtigungen sind nicht verfügbar."}
            </p>
          )}
        </PopoverPanel>
      )}
    </div>
  );
}
