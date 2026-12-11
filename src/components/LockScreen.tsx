"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, LoaderCircle, Lock } from "lucide-react";
import Logo from "./Logo";

export default function LockScreen({ initialError = null }: { initialError?: string | null }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(initialError);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    // Ohne JS (noch nicht hydriert) greift der native Formular-POST als Fallback.
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setError(body.error ?? "Anmeldung fehlgeschlagen");
        setPassword("");
        setBusy(false);
        return;
      }
      // Voller Reload: Cookie ist gesetzt, Server liefert direkt die App.
      // replace() → Lock-Screen landet nicht im Verlauf.
      window.location.replace("/");
    } catch {
      setError("Keine Verbindung");
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center px-6 pb-[max(env(safe-area-inset-bottom),1.5rem)] pt-[max(env(safe-area-inset-top),1.5rem)]">
      <form
        method="post"
        action="/api/auth/login"
        onSubmit={submit}
        className="w-full max-w-xs animate-spark-in"
      >
        <div className="mb-8 flex flex-col items-center gap-3">
          <div className="flex size-12 items-center justify-center rounded-2xl border border-zinc-800/70 bg-card shadow-[0_0_40px_-12px_rgba(251,191,36,0.35)]">
            <Logo className="size-6" />
          </div>
          <h1 className="text-lg font-semibold tracking-tight text-zinc-100">Spark</h1>
        </div>

        <div className="relative">
          <label htmlFor="spark-password" className="sr-only">
            Passwort
          </label>
          <Lock
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-zinc-600"
          />
          <input
            id="spark-password"
            name="password"
            type="password"
            required
            autoFocus
            autoComplete="current-password"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError(null);
            }}
            placeholder="Passwort"
            aria-invalid={error ? true : undefined}
            aria-describedby="spark-login-error"
            className={`h-12 w-full rounded-xl border bg-card pl-10 pr-14 text-base text-zinc-100 outline-none transition placeholder:text-zinc-600 focus:border-zinc-600 md:h-11 md:text-[15px] ${
              error ? "border-red-500/50" : "border-zinc-800/70"
            }`}
          />
          <button
            type="submit"
            disabled={busy}
            aria-label="Entsperren"
            className="absolute right-1 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-lg bg-zinc-100 text-zinc-900 transition hover:bg-white active:scale-95 disabled:bg-zinc-800 disabled:text-zinc-500 md:right-1.5 md:size-8"
          >
            {busy ? <LoaderCircle className="size-4 animate-spin" /> : <ArrowRight className="size-4" />}
          </button>
        </div>
        <p id="spark-login-error" className="mt-3 h-5 text-center text-sm text-red-400" role="alert">
          {error}
        </p>
      </form>
    </main>
  );
}
