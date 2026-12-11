# Spark ⚡

Minimalistische Quick-Capture-App für Ideen. Next.js (App Router) · Tailwind · Supabase · PWA.

- Passwortschutz per `APP_PASSWORD` (HMAC-signierter HttpOnly-Cookie, 90 Tage)
- Datenbank komplett per RLS gesperrt – Zugriff nur serverseitig mit Service-Role-Key
- Live-Sync zwischen Geräten über Supabase Realtime Broadcast (geheimer Channel)
- Optimistic UI, Offline-Queue, `#tags`, Checklisten, Links, `code`, Archiv, Undo

## 1. Supabase

1. Projekt auf [supabase.com](https://supabase.com) anlegen.
2. **SQL Editor** → Inhalt von `supabase/schema.sql` ausführen (idempotent – auch für Updates bestehender Installationen erneut ausführbar).
3. **Project Settings → API**: `Project URL`, `anon`-Key und `service_role`-Key kopieren.
4. Realtime ist standardmäßig aktiv. Falls unter **Realtime → Settings** „Allow public access“ deaktiviert ist, wieder aktivieren (Spark nutzt einen öffentlichen Broadcast-Channel mit geheimem, aus dem Passwort abgeleiteten Namen; es werden nur Sync-Signale, keine Inhalte gesendet).

## 2. Lokal testen

```bash
cp .env.example .env.local   # Werte eintragen
npm install
npm run dev                  # http://localhost:3000
```

| Variable | Zweck |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase-Projekt-URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Nur für Realtime-Broadcast (kein Tabellenzugriff dank RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | Serverseitiger DB-Zugriff – **geheim** |
| `APP_PASSWORD` | Passwort für den Lock-Screen |
| `AUTH_SECRET` | Optional: eigenes Signatur-Secret (sonst aus `APP_PASSWORD` abgeleitet) |

> Der Cookie ist in Production `Secure`. `npm run build && npm start` über plain `http://` funktioniert in Chrome/Firefox auf `localhost`, in Safari nicht – dafür `npm run dev` nutzen.
> Passwortänderung (oder `AUTH_SECRET`-Änderung) meldet alle Geräte ab.

## 3. Vercel-Deployment

1. Repo zu GitHub pushen → auf [vercel.com](https://vercel.com) **Add New → Project** → Repo importieren (Framework: Next.js, keine weiteren Einstellungen nötig).
2. Unter **Settings → Environment Variables** alle Variablen aus `.env.example` eintragen (Production + Preview).
3. **Deploy**. Danach die URL auf dem Smartphone öffnen → „Zum Home-Bildschirm“ (iOS: Teilen-Menü, Android: Browser-Menü).

Alternativ per CLI: `npx vercel` und `npx vercel --prod`.

## Bedienung

| Taste | Aktion |
| --- | --- |
| `n` | Eingabefeld fokussieren |
| `/` | Suche fokussieren |
| `⌘/Ctrl + ↵` | Speichern (umschaltbar auf `↵`, dann `⇧↵` = Zeilenumbruch) |
| `Esc` | Suche leeren / Bearbeiten abbrechen |
| `?` | Shortcut-Übersicht |
| Doppelklick | Idee bearbeiten |

Syntax in Ideen: `#tag`, `` `code` ``, URLs, `- [ ] Aufgabe` / `- [x] erledigt`.

Pro Karte: Status-Punkt (Wichtig / In Arbeit / Roh-Idee / Bereit / Inspiration), Fälligkeit, aufklappbare Unterpunkte, Kopieren als Markdown. Heute fällige und überfällige Ideen erscheinen oben unter **Fällig**. Diktieren per Mikrofon-Button (Chrome, Edge, Safari – nur über HTTPS oder `localhost`).

## Icons neu erzeugen

```bash
node scripts/generate-icons.mjs
```
