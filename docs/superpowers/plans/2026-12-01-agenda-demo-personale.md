# Agenda — modalità demo personale: piano di implementazione

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sostituire il controllo per dominio aziendale con un elenco di email ammesse e permettere "colleghi demo" collegati a calendari Google secondari.

**Architecture:** Stessa app (`agenda-app/`). Una nuova migrazione modifica guardie e schema; il livello auth perde dominio e `hd`; la risoluzione partecipanti mappa email → calendar_id prima di chiamare n8n.

**Tech Stack:** come Fase 1 (Next.js 15, Supabase, Vitest, pgTAP, n8n JSON).

**Spec:** `docs/superpowers/specs/2026-12-01-agenda-demo-personale-design.md` (modifica di `2026-11-26-agenda-aziendale-design.md`)

## Global Constraints

- Tutti i vincoli globali di `docs/superpowers/plans/2026-11-26-agenda-aziendale.md` restano validi **tranne** quelli su dominio aziendale e `hd`.
- Accesso: provider `google` + email attiva in `allowed_users` con `can_login = true`. Nessun controllo di dominio.
- Le migrazioni esistenti non si modificano: nuova migrazione `20261201010000_demo_mode.sql`.
- Errore di lettura di un calendario = occupato (invariato).
- Interfaccia in italiano.

## Review Focus

1. Un collega demo (`can_login = false`) non deve poter accedere anche se qualcuno crea un account Google con quell'email — test pgTAP in Task 1.
2. Rimuovere il controllo dominio non deve aprire l'accesso a utenti non in elenco — test pgTAP e unit test in Task 1.
3. Conflitti e slot devono essere calcolati sui calendar_id ma restituiti/mostrati per persona (email/nome), senza mescolare chiavi — test in Task 2.
4. `calendar_id` immesso dall'admin va validato (niente URL, spazi, valori enormi) — test in Task 2.
5. Disattivare un collega demo lo toglie dalla rubrica e dagli slot — test in Task 2.

---

### Task 1: Accesso per elenco (via dominio e hd)

**Files:**
- Create: `agenda-app/supabase/migrations/20261201010000_demo_mode.sql`
- Modify: `agenda-app/supabase/tests/rls.test.sql`, `agenda-app/supabase/seed.sql`, `agenda-app/src/lib/auth/domain.ts` (+test), `agenda-app/src/lib/auth/session.ts` (+test), `agenda-app/src/app/auth/callback/route.ts` (+test), `agenda-app/src/app/login/*`, `agenda-app/src/lib/env.ts` (+test), `agenda-app/.env.example`, `agenda-app/src/app/(app)/admin/actions.ts` (+test)

**Interfaces:**
- Produces: `isAllowedGoogleUser(user, allowedRow): boolean` — provider google, email presente, riga attiva con `can_login`; `serverEnv()` senza `ALLOWED_DOMAIN`.
- Migrazione: colonne `allowed_users.can_login boolean not null default true`, `allowed_users.calendar_id text null` (check: null oppure 3–254 caratteri, senza spazi, senza `/`); `guard_auth_user` richiede provider google + riga attiva con `can_login`; rimuove trigger/controlli dominio e la colonna `app_settings.allowed_domain`; `list_colleagues()` restituisce anche `calendar_id`.

- [ ] Test pgTAP che falliscono: Gmail in elenco con `can_login` entra; email in elenco con `can_login=false` rifiutata; email fuori elenco rifiutata; admin può inserire email di qualsiasi dominio; cambio email ancora vietato.
- [ ] Unit test che falliscono: `isAllowedGoogleUser` senza hd ok, provider diverso rifiutato, `can_login=false` rifiutato; callback e `requireUser` usano la nuova regola; `addAllowedUser` accetta `@gmail.com`.
- [ ] Implementare; rimuovere `hd` dal pulsante di login e il testo "Solo account aziendali" (→ "Accesso riservato agli utenti autorizzati").
- [ ] `supabase test db`, `vitest`, `tsc`, `lint`, `build` verdi; commit.

### Task 2: Colleghi demo collegati a calendari

**Files:**
- Modify: `agenda-app/src/lib/db/repo.ts` (+test), `agenda-app/src/lib/people.ts` (+test), `agenda-app/src/lib/requests/service.ts` (+test), `agenda-app/src/lib/agent/tools.ts` (+test), `agenda-app/src/app/(app)/admin/*` (+test), `agenda-app/src/app/(app)/nuova/*`

**Interfaces:**
- Consumes: `list_colleagues()` con `calendar_id` (Task 1).
- Produces: `Colleague = { email: string; fullName: string; calendarId: string }` (calendarId = calendar_id ?? email); `listColleagues(): Promise<Colleague[]>`; nel service una mappa email↔calendarId usata per freeBusy e per `attendeeEmails` passati a createEvent; risultati (busy, conflitti, unreadable) rimappati a email prima di uscire dal service.
- Admin: azione `addDemoColleague({ fullName, calendarId })` → inserisce `email = "demo+<slug>@agenda.local"`, `can_login = false`, `calendar_id`; validazione come check DB.

- [ ] Test che falliscono: freeBusy riceve calendarId; conflitti restituiti con email/nome della persona; collega disattivato escluso; `addDemoColleague` rifiuta calendarId con spazi o `/`, non-admin rifiutato; email demo non può accedere (già coperto Task 1).
- [ ] Implementare; nell'admin un form "Aggiungi collega demo" (nome + ID calendario) e la colonna "Calendario".
- [ ] `vitest`, `tsc`, `lint`, `build` verdi; commit.
