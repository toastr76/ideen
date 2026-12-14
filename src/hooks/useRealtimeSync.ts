"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient, type RealtimeChannel, type SupabaseClient } from "@supabase/supabase-js";
import { api, HttpError } from "@/lib/api-client";

const SYNC_EVENT = "sync";

interface Me {
  channels: { tasks: string; ideas?: string };
}

// Eine WebSocket-Verbindung & ein /me-Request für alle Bereiche.
let client: SupabaseClient | null = null;
let mePromise: Promise<Me> | null = null;

function getClient(url: string, anon: string): SupabaseClient {
  client ??= createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

function fetchMe(): Promise<Me> {
  mePromise ??= api<Me>("/api/auth/me").catch((e) => {
    mePromise = null;
    throw e;
  });
  return mePromise;
}

export type RealtimeState = "off" | "connecting" | "live";

/**
 * Supabase Realtime Broadcast über einen geheimen Channel je Bereich.
 * Es werden keine Daten übertragen – nur „bitte neu laden“-Signale.
 */
export function useRealtimeSync(
  scope: "ideas" | "tasks",
  onSync: () => void,
  onUnauthorized?: () => void,
): { realtime: RealtimeState; broadcast: () => void } {
  const [realtime, setRealtime] = useState<RealtimeState>("off");
  const channelRef = useRef<RealtimeChannel | null>(null);
  const cb = useRef({ onSync, onUnauthorized });
  useEffect(() => {
    cb.current = { onSync, onUnauthorized };
  });

  const broadcast = useCallback(() => {
    const ch = channelRef.current;
    if (!ch) return;
    void ch.send({ type: "broadcast", event: SYNC_EVENT, payload: { t: Date.now() } }).catch(() => {});
  }, []);

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anon) return;

    let cancelled = false;
    let channel: RealtimeChannel | null = null;

    (async () => {
      try {
        const me = await fetchMe();
        const name = me.channels[scope];
        if (cancelled || !name) return;
        setRealtime("connecting");
        const sb = getClient(url, anon);
        channel = sb
          .channel(name, { config: { broadcast: { self: false, ack: false } } })
          .on("broadcast", { event: SYNC_EVENT }, () => cb.current.onSync())
          .subscribe((status) => {
            if (cancelled) return;
            if (status === "SUBSCRIBED") {
              setRealtime("live");
              // Verpasste Änderungen während Verbindungsabbruch nachholen.
              cb.current.onSync();
            } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
              setRealtime("connecting");
            }
          });
        channelRef.current = channel;
      } catch (e) {
        if (e instanceof HttpError && e.status === 401) cb.current.onUnauthorized?.();
      }
    })();

    return () => {
      cancelled = true;
      channelRef.current = null;
      if (client && channel) void client.removeChannel(channel);
    };
  }, [scope]);

  return { realtime, broadcast };
}
