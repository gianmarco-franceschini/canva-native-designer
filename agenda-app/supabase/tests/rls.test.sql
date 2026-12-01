-- pgTAP: RLS, privilegi, accesso per elenco (allowed_users con can_login). Tutto in una transazione annullata alla fine.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(121);

-- ---------------------------------------------------------------------------
-- Fixture (come postgres, prima dell'impersonazione)
-- ---------------------------------------------------------------------------
insert into public.app_settings (id, work_hours)
values (1, '{"days":[1],"ranges":[]}')
on conflict (id) do nothing;

insert into public.allowed_users (email, full_name, role, active, can_login, calendar_id) values
  ('rls-a@example.com',          'Anna Test',    'user',  true,  true,  null),
  ('rls-b@example.com',          'Bruno Test',   'user',  true,  true,  null),
  ('rls-capo@example.com',       'Capo Test',    'admin', true,  true,  null),
  ('rls-ex@example.com',         'Ex Collega',   'user',  false, true,  null),
  ('rls-new@example.com',        'Nuovo Test',   'user',  true,  true,  null),
  ('rls-gmail@gmail.com',        'Gina Gmail',   'user',  true,  true,  null),
  ('rls-nologin@gmail.com',      'Nino Nologin', 'admin', true,  false, null),
  ('demo+rls-sala@agenda.local', 'Sala Demo',    'user',  true,  false, 'sala-rls@group.calendar.google.com');

-- Guardia su auth.users ------------------------------------------------------
select throws_ok(
  $$ insert into auth.users (id, email, raw_app_meta_data)
     values ('00000000-0000-0000-0000-0000000000e1', 'rls-capo@example.com',
             '{"provider":"email","providers":["email"]}') $$,
  '42501', 'accesso negato: provider non consentito',
  'auth.users: signup email/password rifiutato anche per un admin in rubrica'
);
select throws_ok(
  $$ insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000e2', 'rls-a@example.com') $$,
  '42501', 'accesso negato: provider non consentito',
  'auth.users: utente senza provider rifiutato'
);
select throws_ok(
  $$ insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000f1', 'x@gmail.com', '{"provider":"google","providers":["google"]}', '{"email_verified":true}') $$,
  '42501', 'accesso negato: utente non autorizzato',
  'auth.users: email Google fuori elenco rifiutata'
);
select throws_ok(
  $$ insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000f2', 'x@example.com@gmail.com', '{"provider":"google","providers":["google"]}', '{"email_verified":true}') $$,
  '42501', 'accesso negato: email non valida',
  'auth.users: email con più @ rifiutata'
);
select throws_ok(
  $$ insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000f3', 'ignoto@example.com', '{"provider":"google","providers":["google"]}', '{"email_verified":true}') $$,
  '42501', 'accesso negato: utente non autorizzato',
  'auth.users: email assente da allowed_users rifiutata'
);
select throws_ok(
  $$ insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000f4', 'rls-ex@example.com', '{"provider":"google","providers":["google"]}', '{"email_verified":true}') $$,
  '42501', 'accesso negato: utente non autorizzato',
  'auth.users: utente disattivato rifiutato'
);
select throws_ok(
  $$ insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000f5', 'rls-nologin@gmail.com', '{"provider":"google","providers":["google"]}', '{"email_verified":true}') $$,
  '42501', 'accesso negato: utente non autorizzato',
  'auth.users: email in elenco con can_login = false rifiutata (anche se admin)'
);
select throws_ok(
  $$ insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000f7', 'Demo+RLS-Sala@agenda.local', '{"provider":"google","providers":["google"]}', '{"email_verified":true}') $$,
  '42501', 'accesso negato: utente non autorizzato',
  'auth.users: collega demo (can_login = false) rifiutato anche con account Google'
);
select throws_ok(
  $$ insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000f8', 'rls-b@example.com', '{"provider":"google","providers":["google"]}', '{"email_verified":false}') $$,
  '42501', 'accesso negato: email non verificata',
  'auth.users: email Google non verificata rifiutata anche se in elenco'
);
select throws_ok(
  $$ insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000f9', 'rls-b@example.com', '{"provider":"google","providers":["google"]}', '{}') $$,
  '42501', 'accesso negato: email non verificata',
  'auth.users: email_verified assente → rifiuto (fail closed)'
);
select throws_ok(
  $$ insert into auth.users (id, email, raw_app_meta_data) values ('00000000-0000-0000-0000-0000000000fa', 'rls-b@example.com', '{"provider":"google","providers":["google"]}') $$,
  '42501', 'accesso negato: email non verificata',
  'auth.users: metadati utente assenti → rifiuto'
);
select throws_ok(
  $$ insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000fb', 'rls-b@example.com', '{"provider":"google","providers":["google"]}', '{"email_verified":"true"}') $$,
  '42501', 'accesso negato: email non verificata',
  'auth.users: email_verified come stringa non accettato (solo booleano true)'
);

select lives_ok(
  $$ insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
       ('00000000-0000-0000-0000-00000000000a', 'RLS-A@Example.com', '{"provider":"google","providers":["google"]}', '{"email_verified":true}'),
       ('00000000-0000-0000-0000-00000000000b', 'rls-b@example.com', '{"provider":"google","providers":["google"]}', '{"email_verified":true}'),
       ('00000000-0000-0000-0000-00000000000c', 'rls-capo@example.com', '{"provider":"google","providers":["google"]}', '{"email_verified":true}') $$,
  'auth.users: utenti in elenco attivi con accesso accettati (email case-insensitive)'
);
select lives_ok(
  $$ insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
     values ('00000000-0000-0000-0000-00000000000d', 'RLS-Gmail@Gmail.com', '{"provider":"google","providers":["google"]}', '{"email_verified":true}') $$,
  'auth.users: account Gmail personale in elenco con can_login accettato'
);
select results_eq(
  $$ select email, full_name, role from public.profiles
     where id = '00000000-0000-0000-0000-00000000000d' $$,
  $$ values ('rls-gmail@gmail.com'::text, 'Gina Gmail'::text, 'user'::text) $$,
  'profiles: creato anche per l''account Gmail'
);

select results_eq(
  $$ select email, full_name, role from public.profiles
     where id = '00000000-0000-0000-0000-00000000000a' $$,
  $$ values ('rls-a@example.com'::text, 'Anna Test'::text, 'user'::text) $$,
  'profiles: creato al primo login copiando nome/ruolo da allowed_users'
);
select is(
  (select role from public.profiles where id = '00000000-0000-0000-0000-00000000000c'),
  'admin', 'profiles: ruolo admin copiato'
);

select throws_ok(
  $$ update auth.users set email = 'rls-a@gmail.com' where id = '00000000-0000-0000-0000-00000000000a' $$,
  '42501', 'accesso negato: cambio email non consentito',
  'auth.users: cambio email verso un altro indirizzo rifiutato'
);
select throws_ok(
  $$ update auth.users set email = 'rls-nologin@gmail.com' where id = '00000000-0000-0000-0000-00000000000d' $$,
  '42501', 'accesso negato: cambio email non consentito',
  'auth.users: cambio email verso una voce senza accesso rifiutato'
);
select throws_ok(
  $$ update auth.users set email = 'rls-new@example.com' where id = '00000000-0000-0000-0000-00000000000a' $$,
  '42501', 'accesso negato: cambio email non consentito',
  'auth.users: cambio email verso un altro collega in rubrica rifiutato'
);
select lives_ok(
  $$ update auth.users set last_sign_in_at = now(), email = email
     where id = '00000000-0000-0000-0000-00000000000a' $$,
  'auth.users: aggiornamenti senza cambio email consentiti'
);

-- Dati di A e B
insert into public.conversations (id, user_id, title) values
  ('10000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'conv A'),
  ('10000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'conv B');
insert into public.messages (conversation_id, role, content) values
  ('10000000-0000-0000-0000-00000000000a', 'user', '"ciao da A"'),
  ('10000000-0000-0000-0000-00000000000b', 'user', '"ciao da B"');
insert into public.event_requests (id, user_id, title, start_at, end_at, attendee_emails) values
  ('20000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a', 'riunione A',
   '2026-12-01 09:00+01', '2026-12-01 10:00+01', '{rls-b@example.com}'),
  ('20000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b', 'riunione B',
   '2026-12-01 11:00+01', '2026-12-01 12:00+01', '{rls-a@example.com}');
insert into public.audit_log (actor_id, action, target_type) values
  ('00000000-0000-0000-0000-00000000000a', 'fixture', 'test');

-- ---------------------------------------------------------------------------
-- Utente A (non admin)
-- ---------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select is((select public.is_admin()), false, 'A: is_admin() falso');

select results_eq(
  $$ select id from public.event_requests $$,
  $$ values ('20000000-0000-0000-0000-00000000000a'::uuid) $$,
  'A: vede solo le proprie event_requests'
);
select is_empty(
  $$ select 1 from public.event_requests where user_id = '00000000-0000-0000-0000-00000000000b' $$,
  'A: non legge le event_requests di B'
);
select is_empty(
  $$ select 1 from public.conversations where user_id = '00000000-0000-0000-0000-00000000000b' $$,
  'A: non legge le conversations di B'
);
select is(
  (select count(*)::int from public.conversations), 1, 'A: vede solo la propria conversation'
);
select is_empty(
  $$ select 1 from public.messages where conversation_id = '10000000-0000-0000-0000-00000000000b' $$,
  'A: non legge i messages di B'
);
select throws_ok(
  $$ insert into public.messages (conversation_id, role, content)
     values ('10000000-0000-0000-0000-00000000000b', 'user', '"intruso"') $$,
  '42501', null, 'A: non scrive messages nella conversation di B'
);
select throws_ok(
  $$ insert into public.messages (conversation_id, role, content, created_at)
     values ('10000000-0000-0000-0000-00000000000a', 'assistant', '"falso"', now() - interval '1 day') $$,
  '42501', null, 'A: non scrive messages nemmeno nella propria conversation'
);
select throws_ok(
  $$ delete from public.messages where conversation_id = '10000000-0000-0000-0000-00000000000a' $$,
  '42501', null, 'A: non cancella i propri messages'
);
select throws_ok(
  $$ insert into public.conversations (user_id, title) values ('00000000-0000-0000-0000-00000000000a', 'mia') $$,
  '42501', null, 'A: non crea conversations (solo lato server)'
);
select throws_ok(
  $$ update public.conversations set title = 'x' where id = '10000000-0000-0000-0000-00000000000a' $$,
  '42501', null, 'A: non modifica le proprie conversations'
);
select throws_ok(
  $$ delete from public.conversations where id = '10000000-0000-0000-0000-00000000000a' $$,
  '42501', null, 'A: non cancella le proprie conversations (cronologia non azzerabile)'
);
select throws_ok(
  $$ update public.event_requests set title = 'hack'
     where id = '20000000-0000-0000-0000-00000000000b' $$,
  '42501', null, 'A: non modifica le event_requests di B'
);
select throws_ok(
  $$ update public.event_requests set status = 'confirmed', google_event_id = 'finto'
     where id = '20000000-0000-0000-0000-00000000000a' $$,
  '42501', null, 'A: non modifica nemmeno le proprie event_requests (stato non manipolabile)'
);
select throws_ok(
  $$ insert into public.event_requests (user_id, title, start_at, end_at)
     values ('00000000-0000-0000-0000-00000000000b', 'finta', now(), now() + interval '1 hour') $$,
  '42501', null, 'A: non crea event_requests a nome di B'
);
select throws_ok(
  $$ insert into public.event_requests (title, start_at, end_at, status)
     values ('già confermata', now(), now() + interval '1 hour', 'confirmed') $$,
  '42501', null, 'A: non crea event_requests già confermate'
);
select throws_ok(
  $$ insert into public.event_requests (user_id, title, start_at, end_at)
     values ('00000000-0000-0000-0000-00000000000a', 'mia', now(), now() + interval '1 hour') $$,
  '42501', null, 'A: non inserisce event_requests nemmeno a proprio nome (solo lato server)'
);
select is_empty($$ select 1 from public.audit_log $$, 'A: non legge audit_log');
select throws_ok(
  $$ insert into public.audit_log (action, target_type) values ('falso', 'test') $$,
  '42501', null, 'A: non scrive audit_log'
);
select throws_ok(
  $$ insert into public.allowed_users (email, full_name) values ('rls-z@example.com', 'Z') $$,
  '42501', null, 'A: non inserisce in allowed_users'
);
select is_empty(
  $$ update public.allowed_users set role = 'admin' where email = 'rls-a@example.com' returning email $$,
  'A: non modifica allowed_users (nemmeno sé stesso)'
);
select throws_ok(
  $$ delete from public.allowed_users where email = 'rls-b@example.com' $$,
  '42501', null, 'A: nessun privilegio delete su allowed_users'
);
select is_empty(
  $$ select 1 from public.allowed_users $$,
  'A: non legge allowed_users (nemmeno le righe attive)'
);
select results_eq(
  $$ select email, full_name, calendar_id from public.list_colleagues()
     where email like 'rls-%' or email like 'demo+rls-%' order by email collate "C" $$,
  $$ values ('demo+rls-sala@agenda.local'::text, 'Sala Demo'::text, 'sala-rls@group.calendar.google.com'::text),
            ('rls-a@example.com', 'Anna Test', null),
            ('rls-b@example.com', 'Bruno Test', null),
            ('rls-capo@example.com', 'Capo Test', null),
            ('rls-gmail@gmail.com', 'Gina Gmail', null),
            ('rls-new@example.com', 'Nuovo Test', null),
            ('rls-nologin@gmail.com', 'Nino Nologin', null) $$,
  'A: list_colleagues() restituisce nome/email/calendar_id dei colleghi attivi, demo compresi'
);
select results_eq(
  $$ select id from public.profiles $$,
  $$ values ('00000000-0000-0000-0000-00000000000a'::uuid) $$,
  'A: legge solo il proprio profilo'
);
select throws_ok(
  $$ update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000000a' $$,
  '42501', null, 'A: non modifica il proprio ruolo'
);
select is((select id from public.app_settings), 1, 'A: legge app_settings');
select is_empty(
  $$ update public.app_settings set work_hours = '{}' returning id $$,
  'A: non modifica app_settings'
);
select is_empty(
  $$ update public.allowed_users set can_login = true, calendar_id = 'x@group.calendar.google.com'
     where email = 'rls-nologin@gmail.com' returning email $$,
  'A: non concede l''accesso a un collega senza accesso'
);
select throws_ok(
  $$ insert into public.allowed_users (email, full_name, can_login, calendar_id)
     values ('demo+rls-intruso@agenda.local', 'Intruso', false, 'intruso@group.calendar.google.com') $$,
  '42501', null, 'A: non aggiunge colleghi demo'
);
select throws_ok(
  $$ insert into public.closures (day, label) values ('2026-12-24', 'chiuso') $$,
  '42501', null, 'A: non scrive closures'
);

-- ---------------------------------------------------------------------------
-- Admin
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);

select is((select public.is_admin()), true, 'admin: is_admin() vero');
select isnt_empty($$ select 1 from public.audit_log $$, 'admin: legge audit_log');
select throws_ok(
  $$ update public.audit_log set action = 'modificato' $$,
  '42501', null, 'admin: non modifica audit_log'
);
select throws_ok(
  $$ delete from public.audit_log $$,
  '42501', null, 'admin: non cancella audit_log'
);
select lives_ok(
  $$ insert into public.allowed_users (email, full_name) values ('rls-z@example.com', 'Zeta Test') $$,
  'admin: inserisce in allowed_users'
);
select is(
  (select created_by from public.allowed_users where email = 'rls-z@example.com'),
  '00000000-0000-0000-0000-00000000000c'::uuid, 'admin: created_by impostato a auth.uid()'
);
select throws_ok(
  $$ insert into public.allowed_users (email, full_name, created_by)
     values ('rls-y@example.com', 'Y', '00000000-0000-0000-0000-00000000000a') $$,
  '42501', null, 'admin: created_by non falsificabile'
);
select lives_ok(
  $$ insert into public.allowed_users (email, full_name) values ('rls-ext@gmail.com', 'Esterna Gmail') $$,
  'admin: inserisce email di qualsiasi dominio (Gmail)'
);
select is(
  (select can_login from public.allowed_users where email = 'rls-ext@gmail.com'), true,
  'admin: can_login vero per default'
);
select lives_ok(
  $$ insert into public.allowed_users (email, full_name, can_login, calendar_id)
     values ('demo+rls-aula@agenda.local', 'Aula Demo', false, 'abc123@group.calendar.google.com') $$,
  'admin: inserisce un collega demo senza accesso con calendar_id'
);
select throws_ok(
  $$ insert into public.allowed_users (email, full_name) values ('Maiuscola@Gmail.com', 'M') $$,
  '23514', null, 'admin: email non minuscola rifiutata (check di formato)'
);
select throws_ok(
  $$ insert into public.allowed_users (email, full_name) values ('non-una-email', 'M') $$,
  '23514', null, 'admin: email malformata rifiutata (check di formato)'
);
select throws_ok(
  $$ update public.allowed_users set calendar_id = 'con spazio@group.calendar.google.com'
     where email = 'demo+rls-aula@agenda.local' $$,
  '23514', null, 'admin: calendar_id con spazi rifiutato'
);
select throws_ok(
  $$ update public.allowed_users set calendar_id = 'https://evil.example.com/cal'
     where email = 'demo+rls-aula@agenda.local' $$,
  '23514', null, 'admin: calendar_id con / (URL) rifiutato'
);
select throws_ok(
  $$ update public.allowed_users set calendar_id = 'ab' where email = 'demo+rls-aula@agenda.local' $$,
  '23514', null, 'admin: calendar_id troppo corto rifiutato'
);
select throws_ok(
  $$ update public.allowed_users set calendar_id = repeat('a', 255) where email = 'demo+rls-aula@agenda.local' $$,
  '23514', null, 'admin: calendar_id oltre 254 caratteri rifiutato'
);
select throws_ok(
  $$ update public.allowed_users set calendar_id = 'cal<script>@group.calendar.google.com'
     where email = 'demo+rls-aula@agenda.local' $$,
  '23514', null, 'admin: calendar_id con caratteri fuori elenco rifiutato'
);
select throws_ok(
  $$ update public.allowed_users set calendar_id = 'cal?x=1@group.calendar.google.com'
     where email = 'demo+rls-aula@agenda.local' $$,
  '23514', null, 'admin: calendar_id con ? e = rifiutato'
);
select lives_ok(
  $$ update public.allowed_users set calendar_id = 'c_A1b2.x-y+z@group.calendar.google.com'
     where email = 'demo+rls-aula@agenda.local' $$,
  'admin: calendar_id con lettere, cifre e ._@+- accettato'
);
select results_eq(
  $$ update public.allowed_users set can_login = true, calendar_id = repeat('a', 254)
     where email = 'demo+rls-aula@agenda.local' returning can_login, char_length(calendar_id) $$,
  $$ values (true, 254) $$,
  'admin: modifica can_login e calendar_id (254 caratteri ammessi)'
);
select throws_ok(
  $$ update public.allowed_users set email = 'rls-b2@example.com' where email = 'rls-b@example.com' $$,
  '42501', null, 'admin: email di allowed_users non modificabile'
);
select results_eq(
  $$ update public.allowed_users set full_name = 'Bruno Nuovo', active = true
     where email = 'rls-b@example.com' returning full_name $$,
  $$ values ('Bruno Nuovo'::text) $$,
  'admin: modifica nome/ruolo/attivo in allowed_users'
);
select results_eq(
  $$ update public.app_settings set work_hours = '{"days":[1,2],"ranges":[]}', updated_at = now()
     returning id $$,
  $$ values (1) $$,
  'admin: modifica gli orari in app_settings'
);
select lives_ok(
  $$ insert into public.closures (day, label) values ('2026-12-24', 'chiuso') $$,
  'admin: scrive closures'
);
select is(
  (select count(*)::int from public.profiles where email like 'rls-%'), 4,
  'admin: legge tutti i profili'
);
select is_empty(
  $$ select 1 from public.event_requests where user_id = '00000000-0000-0000-0000-00000000000a' $$,
  'admin: non legge le event_requests altrui'
);

-- ---------------------------------------------------------------------------
-- service_role: audit_log solo insert/select
-- ---------------------------------------------------------------------------
set local role service_role;
select lives_ok(
  $$ insert into public.audit_log (action, target_type, details) values ('test', 'test', '{"ok":true}') $$,
  'service_role: inserisce in audit_log'
);
select throws_ok(
  $$ update public.audit_log set action = 'modificato' $$,
  '42501', null, 'service_role: non modifica audit_log'
);
select throws_ok(
  $$ delete from public.audit_log $$,
  '42501', null, 'service_role: non cancella audit_log'
);
select throws_ok(
  $$ truncate public.audit_log $$,
  '42501', null, 'service_role: non svuota audit_log'
);
select lives_ok(
  $$ insert into public.allowed_users (email, full_name) values ('rls-svc@gmail.com', 'Servizio Gmail') $$,
  'service_role: inserisce email di qualsiasi dominio in allowed_users'
);
select lives_ok(
  $$ with c as (
       insert into public.conversations (user_id, title)
       values ('00000000-0000-0000-0000-00000000000a', 'via server') returning id
     )
     insert into public.messages (conversation_id, role, content) select id, 'user', '"ciao"' from c $$,
  'service_role: crea conversations e messages'
);
select lives_ok(
  $$ insert into public.event_requests (user_id, title, start_at, end_at)
     values ('00000000-0000-0000-0000-00000000000a', 'via server', now(), now() + interval '1 hour') $$,
  'service_role: inserisce event_requests con user_id esplicito'
);
select results_eq(
  $$ update public.event_requests set status = 'confirming'
     where id = '20000000-0000-0000-0000-00000000000a'
       and user_id = '00000000-0000-0000-0000-00000000000a' and status = 'pending'
     returning status $$,
  $$ values ('confirming'::text) $$,
  'service_role: transizione condizionale riuscita'
);
select is_empty(
  $$ update public.event_requests set status = 'confirming'
     where id = '20000000-0000-0000-0000-00000000000a'
       and user_id = '00000000-0000-0000-0000-00000000000a' and status = 'pending'
     returning status $$,
  'service_role: la stessa transizione ripetuta non tocca righe'
);

-- ---------------------------------------------------------------------------
-- anon: nessun accesso
-- ---------------------------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok($$ select 1 from public.event_requests $$, '42501', null, 'anon: nessun accesso a event_requests');
select throws_ok($$ select * from public.list_colleagues() $$, '42501', null, 'anon: non esegue list_colleagues()');
select throws_ok($$ select 1 from public.allowed_users $$, '42501', null, 'anon: nessun accesso a allowed_users');

-- ---------------------------------------------------------------------------
-- Owner e invarianti di schema
-- ---------------------------------------------------------------------------
reset role;
select throws_ok(
  $$ delete from public.audit_log $$,
  '42501', 'audit_log è immutabile', 'owner: audit_log immutabile anche per il proprietario'
);
select is(
  (select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity), 0,
  'RLS attiva su ogni tabella di public'
);
select hasnt_column('public', 'app_settings', 'allowed_domain', 'app_settings: nessun dominio configurato');
select hasnt_function('public', 'guard_allowed_user_domain', 'allowed_users: nessuna guardia di dominio');
select is(
  (select count(*)::int from pg_trigger where tgrelid = 'public.allowed_users'::regclass and tgname = 'guard_allowed_user_domain'),
  0, 'allowed_users: trigger di dominio rimosso'
);

-- list_colleagues(): eseguibile solo da authenticated.
select is(has_function_privilege('anon', 'public.list_colleagues()', 'execute'), false,
  'list_colleagues: nessun EXECUTE ad anon');
select is(has_function_privilege('authenticated', 'public.list_colleagues()', 'execute'), true,
  'list_colleagues: EXECUTE ad authenticated');
select is(has_function_privilege('service_role', 'public.list_colleagues()', 'execute'), false,
  'list_colleagues: nessun EXECUTE a service_role');
select is(
  coalesce((select bool_or(acl.grantee = 0) from pg_proc p, aclexplode(p.proacl) acl
            where p.oid = 'public.list_colleagues()'::regprocedure), false),
  false, 'list_colleagues: nessun EXECUTE a PUBLIC');
select is(
  (select prosecdef and proconfig @> array['search_path=""'] from pg_proc
   where oid = 'public.list_colleagues()'::regprocedure),
  true, 'list_colleagues: SECURITY DEFINER con search_path vuoto');

-- Privilegi di colonna di authenticated su allowed_users.
select is(has_column_privilege('authenticated', 'public.allowed_users', 'can_login', 'INSERT'), true,
  'allowed_users: authenticated può inserire can_login (soggetto a RLS admin)');
select is(has_column_privilege('authenticated', 'public.allowed_users', 'calendar_id', 'UPDATE'), true,
  'allowed_users: authenticated può aggiornare calendar_id (soggetto a RLS admin)');
select is(has_column_privilege('authenticated', 'public.allowed_users', 'email', 'UPDATE'), false,
  'allowed_users: email non aggiornabile');
select is(has_column_privilege('authenticated', 'public.allowed_users', 'created_by', 'INSERT'), false,
  'allowed_users: created_by non inseribile');

-- ---------------------------------------------------------------------------
-- revoke_user_sessions(): solo service_role può chiudere le sessioni di un utente
-- ---------------------------------------------------------------------------
insert into auth.sessions (id, user_id) values
  ('30000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000a'),
  ('30000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-00000000000b');
insert into auth.refresh_tokens (token, user_id, session_id) values
  ('rls-rt-a', '00000000-0000-0000-0000-00000000000a', '30000000-0000-0000-0000-00000000000a');

select is(has_function_privilege('public', 'public.revoke_user_sessions(uuid)', 'execute'), false,
  'revoke_user_sessions: nessun EXECUTE a PUBLIC');
select is(has_function_privilege('anon', 'public.revoke_user_sessions(uuid)', 'execute'), false,
  'revoke_user_sessions: nessun EXECUTE ad anon');
select is(has_function_privilege('authenticated', 'public.revoke_user_sessions(uuid)', 'execute'), false,
  'revoke_user_sessions: nessun EXECUTE ad authenticated');
select is(has_function_privilege('service_role', 'public.revoke_user_sessions(uuid)', 'execute'), true,
  'revoke_user_sessions: EXECUTE a service_role');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
select throws_ok(
  $$ select public.revoke_user_sessions('00000000-0000-0000-0000-00000000000a') $$,
  '42501', null, 'authenticated: non può chiudere le sessioni di un collega'
);
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok(
  $$ select public.revoke_user_sessions('00000000-0000-0000-0000-00000000000a') $$,
  '42501', null, 'anon: non può chiudere sessioni'
);
set local role service_role;
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
select lives_ok(
  $$ select public.revoke_user_sessions('00000000-0000-0000-0000-00000000000a') $$,
  'service_role: chiude le sessioni di un utente'
);
reset role;
select is(
  (select count(*)::int from auth.sessions where user_id = '00000000-0000-0000-0000-00000000000a'), 0,
  'revoke_user_sessions: sessioni dell''utente eliminate'
);
select is(
  (select count(*)::int from auth.refresh_tokens where token = 'rls-rt-a'), 0,
  'revoke_user_sessions: refresh token eliminati in cascata'
);
select is(
  (select count(*)::int from auth.sessions where user_id = '00000000-0000-0000-0000-00000000000b'), 1,
  'revoke_user_sessions: sessioni degli altri utenti intatte'
);

-- Privilegi di default per oggetti futuri: niente per anon, niente EXECUTE a PUBLIC.
create function public.zz_probe_fn() returns int language sql as 'select 1';
create table public.zz_probe_t (id int);
select is(has_function_privilege('anon', 'public.zz_probe_fn()', 'execute'), false,
  'default: anon non esegue funzioni nuove');
select is(
  coalesce((select bool_or(acl.grantee = 0) from pg_proc p, aclexplode(p.proacl) acl
            where p.oid = 'public.zz_probe_fn()'::regprocedure), true),
  false, 'default: EXECUTE non concesso a PUBLIC sulle funzioni nuove');
select is(has_table_privilege('anon', 'public.zz_probe_t', 'select'), false,
  'default: anon non legge tabelle nuove');

-- Togliere l'accesso all'admin (can_login = false) ha effetto immediato su is_admin().
update public.allowed_users set can_login = false where email = 'rls-capo@example.com';
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select is((select public.is_admin()), false, 'admin senza accesso: is_admin() falso');
reset role;
update public.allowed_users set can_login = true where email = 'rls-capo@example.com';

-- Disattivare l'admin in allowed_users ha effetto immediato su is_admin().
update public.allowed_users set active = false where email = 'rls-capo@example.com';
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
select is((select public.is_admin()), false, 'admin disattivato: is_admin() falso');
reset role;

-- Il ruolo assegnato dall'admin si propaga a profiles.
update public.allowed_users set role = 'admin' where email = 'rls-a@example.com';
select is(
  (select role from public.profiles where id = '00000000-0000-0000-0000-00000000000a'),
  'admin', 'allowed_users → profiles: ruolo sincronizzato'
);

-- Togliere can_login a un utente non ancora entrato blocca la sua registrazione.
update public.allowed_users set can_login = false where email = 'rls-new@example.com';
select throws_ok(
  $$ insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000f6', 'rls-new@example.com', '{"provider":"google","providers":["google"]}', '{"email_verified":true}') $$,
  '42501', 'accesso negato: utente non autorizzato',
  'auth.users: can_login tolto → registrazione rifiutata'
);

select * from finish();
rollback;
