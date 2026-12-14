# Spark ⚡

Minimalistische App für gemeinsame Aufgaben (zu zweit) und private Ideen. Next.js (App Router) · Tailwind · Supabase · PWA · Web-Push.

- Zwei Rollen: `APP_PASSWORD` → **Owner** (Tabs *Aufgaben* + *Ideen*), `PARTNER_PASSWORD` → **Partnerin** (nur *Aufgaben*, `/api/ideas` → 403)
- Passwortschutz per HMAC-signiertem HttpOnly-Cookie (90 Tage, Rolle im Token)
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
| `PARTNER_PASSWORD` | Optional: Passwort der Partnerin (nur Aufgaben-Tab) |
| `OWNER_NAME` / `PARTNER_NAME` | Anzeigenamen (Fallback „Ich“ / „Partnerin“) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Web-Push – erzeugen mit `npx web-push generate-vapid-keys` |
| `VAPID_SUBJECT` | Kontakt für Push-Dienste (Fallback `mailto:spark@example.com`) |
| `CRON_SECRET` | Schutz für `/api/cron/reminders` |
| `APP_TIMEZONE` | Optional, Fallback `Europe/Berlin` (Datum für wiederkehrende Aufgaben) |

> Der Cookie ist in Production `Secure`. `npm run build && npm start` über plain `http://` funktioniert in Chrome/Firefox auf `localhost`, in Safari nicht – dafür `npm run dev` nutzen.
> Passwortänderung (oder `AUTH_SECRET`-Änderung) meldet alle Geräte ab.

## 3. Vercel-Deployment

1. Repo zu GitHub pushen → auf [vercel.com](https://vercel.com) **Add New → Project** → Repo importieren (Framework: Next.js, keine weiteren Einstellungen nötig).
2. Unter **Settings → Environment Variables** alle Variablen aus `.env.example` eintragen (Production + Preview).
3. **Deploy**. Danach die URL auf dem Smartphone öffnen → „Zum Home-Bildschirm“ (iOS: Teilen-Menü, Android: Browser-Menü).

Alternativ per CLI: `npx vercel` und `npx vercel --prod`.

## Push-Erinnerungen (Cron)

`GET /api/cron/reminders` verschickt 3-Stunden-Erinnerungen und „Heute fällig“-Pushes (Ruhezeit 22–8 Uhr Berlin, Fälligkeiten ab 8:30). Vercel Hobby erlaubt nur **einen** Cron pro Tag – deshalb gibt es bewusst **keine** `vercel.json`. Stattdessen einen externen Dienst (z. B. cron-job.org) alle 15–30 Minuten aufrufen lassen:

```
https://<deine-domain>/api/cron/reminders?secret=<CRON_SECRET>
```

(oder mit Header `Authorization: Bearer <CRON_SECRET>`). Die Glocke im Header aktiviert Push pro Gerät; auf dem iPhone geht das nur in der installierten Home-Bildschirm-App.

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
