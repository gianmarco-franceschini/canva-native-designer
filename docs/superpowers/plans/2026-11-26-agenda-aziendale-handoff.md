# Agenda aziendale — stato e passaggio di consegne (Fase 1)

Aggiornato: 2026-12-01. Branch: claude/internal-scheduling-webapp-rghx23 (HEAD c5daafb).

## Stato
- Task 1–9 del piano completati, ognuno con revisione separata; revisione finale dell'intero branch e relativa ondata di correzioni chiuse senza problemi aperti.
- Test: 361 Vitest, 89 pgTAP; tsc, lint e build puliti.
- Task 10 (collegamento servizi reali + anteprima Vercel) NON eseguito: richiede l'utente.

## Decisioni dell'utente
- Demo: Supabase piano gratuito, Vercel Hobby (gratuito).
- Connettore n8n da ricollegare (account ricreato) prima del Task 10, poi nuova sessione.

## Checklist Task 10 (dal registro)
- Dominio reale: stesso valore in env ALLOWED_DOMAIN e in app_settings.allowed_domain (seed.sql); email del primo admin nel seed.
- Supabase: progetto piano free, regione UE; applicare migrazioni + seed; eseguire supabase/tests/rls.test.sql; get_advisors sicurezza.
- Supabase Auth: SOLO provider Google (disattivare Email e Phone); redirect URL delle anteprime Vercel.
- Google Cloud: OAuth client, schermata di consenso Internal; verificare con un login reale che identities[google].identity_data.custom_claims.hd sia presente.
- n8n: importare i 3 JSON di agenda-app/n8n/ (README), selezionare la credenziale 'Google Calendar agenda@' nei 6 nodi HTTP, variabili AGENDA_WEBHOOK_SECRET e AGENDA_SHARED_CALENDAR_ID (verificare disponibilità $vars nel piano), verificare raw body / require('crypto'); test reale freebusy sui 10 indirizzi.
- Verificare che revoke_user_sessions funzioni sul progetto reale (DELETE su auth.sessions).
- Vercel Hobby: progetto su agenda-app/, variabili server-only, Deployment Protection, deploy di anteprima (non produzione); verificare durata massima funzioni (chat/confirm 60 s).
- Checklist manuale: login esterno rifiutato; proposta → evento + inviti; doppio clic → un evento; 'Conferma comunque'; annullamento; header di sicurezza.

## Decisioni prese durante lo sviluppo (Rulings)
- Ruling R1: T4 step 5 runs pgTAP against local Supabase (`npx supabase start`, Docker available); if local stack fails, RLS run deferred to T10 — why: project not created yet — cost if wrong: RLS bugs found later.
- Ruling R2: T7 delivers workflow JSON files + verify-signature.js in repo, validated offline (n8n validate tool if available); creating/activating in the user's n8n instance and live tests move to T10 — why: external side effect + credentials missing — cost if wrong: workflow fixes during T10.
- Ruling R3: T10 is executed only with the user (credentials, Supabase cost confirmation, Vercel preview). Stop before T10.
- Task 1: Ruling R4: CSP plan-mandated findings — Task 1 now uses `script-src 'self' 'unsafe-inline'` (+ `'unsafe-eval'` only when NODE_ENV=development), `font-src 'self'` (fonts via next/font, drop Google Fonts hosts from CSP), connect-src https + wss origin of Supabase — why: brief CSP breaks hydration/fonts — cost if wrong: weaker XSS posture until R5.
- Ruling R5: nonce-based CSP (`'nonce-…' 'strict-dynamic'`) moves to Task 6 together with middleware — carry into T6 dispatch.
- Ruling R6: findFreeSlots returns non-overlapping suggestions (grid from range start, resume after accepted slot) — why: matches brief example, distinct options are more useful — cost if wrong: fewer near-duplicate options.
- Ruling R7: n8n wire contract fixed by T3 (T7 must match): freebusy req {emails,timeMin,timeMax}; resp {calendars:{email:{busy?:[{start,end}],error?|errors?}}}; create resp {status:"created",eventId,htmlLink}|{status:"conflict",busy:{email:[{start,end}]}}; cancel resp {status:"cancelled"}. Missing email in response = unreadable+busy.
- Ruling R8: event_requests — authenticated gets SELECT only (own rows); insert/update/transition go through service-role client in repo with explicit user_id filters — why: users could forge status/fields via REST — cost if wrong: repo must never skip user_id filter (tests pin it).
- Ruling R9: replace security_invoker `colleagues` view with SECURITY DEFINER function `list_colleagues()` (email, full_name of active users; execute to authenticated only); allowed_users select only for admins — why: hides roles from non-admins — cost if wrong: small (deviates from plan text "vista security_invoker").
- Ruling R10: requireUser (T6) must check allowed_users.active on every request — carry into T6.
- Ruling R11: T6 login callback active-check uses service client (allowed_users admin-only).
- Ruling R12: conversations & messages follow R8 — authenticated SELECT own rows only; all writes (create conversation, append message, delete) via service client with explicit user_id; rate limit counts from append-only audit_log action 'chat_message' — why: counter reset + forged roles — cost if wrong: extra service-role surface in repo.
- Ruling R13: T6 callback must require Google `hd` claim (user_metadata.custom_claims.hd) == ALLOWED_DOMAIN; T10: OAuth consent screen Internal.
- Ruling R14: on N8nError timeout/http during confirm → confirming→pending (retry-safe via WF2 requestId idempotency), not failed; createEvent timeout 30s; failed only for invalid_response — why: avoids orphan Google events + duplicate invites — cost if wrong: user may retry against a stuck n8n (idempotent anyway). Deviates from plan line "timeout → failed".
- Parked: undici@5.29.0/@fastify/busboy high via @ai-sdk/provider-utils 3.x — Ruling R15: accept for demo; download path unreachable (user parts text-only); revisit with AI SDK major upgrade — cost if wrong: exposure if file parts ever enabled.
- Parked: orphan Google event if user abandons a pending request after a timeout — Ruling R16: accept for demo; admin log flags event_confirm_retryable — cost if wrong: rare stray events to delete by hand.

## Note minori rimandate
- Task 1: minor (deferred): boilerplate page.tsx/public svgs/README — fixed in round 1 (Italian placeholder).
- Task 1: minor (deferred): N8N_BASE_URL not validated as URL; npm audit triage before preview; turbopack build default.
- Task 1: minor (deferred): local http Supabase gets no ws:// in connect-src.
- Task 2: minor (deferred): findFreeSlots no guard for step/duration <= 0 (infinite loop risk) — final review should require guard; unsorted ranges; localeCompare in conflicts sort.
- Task 3: minor (deferred, recommend fix before merge): empty calendar entry {} treated as free (should be unreadable); conflict-response keys not lower-cased; empty secret not rejected (serverEnv/createN8nClient); redirect:"error"; untested create/cancel error paths.
- Task 4: minor (deferred): appendMessage content null not typed; rate limit check-then-act burst; service_role can change allowed_domain.
- Task 5: minor (deferred): double-cancel may call cancelEvent twice (WF3 must be idempotent); request stuck in confirming if final transition fails (log only); proposeEvent lets N8nError propagate (callers must catch).
- Task 6: minor (deferred, fix before merge): read hd from identities[google].identity_data (user_metadata writable); APP_ORIGIN for redirects; form-action 'self' only; /login redirect when signed in. Accepted: no audit for code-less callback hits (anti-flood).
- Task 7: minor (deferred): saveDataSuccessExecution none in workflow settings; description length cap; base64 fallback in filesystem mode; non-atomic create (covered by app).
- Task 8: minor (deferred): duplicate requireUser in layout+page (cache()); slot chips/"Torna alle" from design not built; chat reload not built; rate-limit burst.
- Task 9: minor (deferred): no last-admin guard / no confirm on demoting others; conflict badge heuristic; timeline 08-19 fixed; supabase start needs -x postgres-meta (registry limits).

## Aggiornamento 2026-12-04 — modalità demo personale
- Spec: `docs/superpowers/specs/2026-12-01-agenda-demo-personale-design.md`; piano: `docs/superpowers/plans/2026-12-01-agenda-demo-personale.md` — Task 1 e 2 completati e revisionati (HEAD a4e7ffc).
- Accesso: elenco `allowed_users` (active + can_login) + provider Google + email verificata da Google; nessun dominio, nessun `hd`.
- Colleghi demo: `can_login=false` + `calendar_id` (calendario secondario dell'utente); il service mappa email↔calendarId.
- Task 10 aggiornato: email Gmail dell'admin nel seed; app OAuth Google in modalità Testing (test users); verificare dal vivo che `email_verified` arrivi come JSON true e che un calendario secondario come invitato riceva l'evento; credenziale n8n sull'account personale; `AGENDA_SHARED_CALENDAR_ID` = calendario "Agenda demo".
- Note minori aggiuntive: addDemoColleague non rifiuta un calendario già usato; nessun toggle can_login (se aggiunto, deve revocare le sessioni).
