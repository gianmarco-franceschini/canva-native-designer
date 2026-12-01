-- Modalità demo personale: accesso per elenco, non per dominio.
-- - Si entra con un account Google (anche Gmail personale) solo se l'email è attiva in
--   allowed_users con can_login = true. Spariscono dominio configurato e relative guardie.
-- - allowed_users diventa la rubrica delle persone: un "collega demo" ha can_login = false
--   e calendar_id = ID di un calendario Google secondario (se nullo si usa l'email).
-- Restano: solo provider Google, divieto di cambio email, utente attivo ricontrollato
-- dall'app a ogni richiesta, sessioni revocate alla disattivazione.

-- ---------------------------------------------------------------------------
-- Via il dominio
-- ---------------------------------------------------------------------------

drop trigger guard_allowed_user_domain on public.allowed_users;
drop function public.guard_allowed_user_domain();
alter table public.app_settings drop column allowed_domain;

-- ---------------------------------------------------------------------------
-- Rubrica: accesso e calendario per persona
-- ---------------------------------------------------------------------------

alter table public.allowed_users
  add column can_login boolean not null default true,
  add column calendar_id text
    constraint allowed_users_calendar_id_check check (
      calendar_id is null
      or calendar_id ~ '^[A-Za-z0-9._@+-]{3,254}$'
    );

-- ---------------------------------------------------------------------------
-- Guardia sugli utenti di auth:
-- - INSERT: solo provider Google con email verificata da Google (email_verified = true nei
--   metadati scritti da GoTrue al primo login; assente o diverso → rifiuto), email ben
--   formata, attiva in allowed_users e con can_login. Nessun dominio: senza la verifica un
--   account Google creato su un indirizzo altrui non verificato potrebbe impersonarlo.
-- - UPDATE: qualunque cambio di email è rifiutato (l'identità è legata all'email Google).
-- ---------------------------------------------------------------------------

create or replace function public.guard_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(new.email);
begin
  if tg_op = 'UPDATE' then
    if new.email is distinct from old.email then
      raise exception 'accesso negato: cambio email non consentito' using errcode = '42501';
    end if;
    return new;
  end if;

  if coalesce(new.raw_app_meta_data ->> 'provider', '') <> 'google' then
    raise exception 'accesso negato: provider non consentito' using errcode = '42501';
  end if;
  if (new.raw_user_meta_data -> 'email_verified') is distinct from 'true'::jsonb then
    raise exception 'accesso negato: email non verificata' using errcode = '42501';
  end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+$' then
    raise exception 'accesso negato: email non valida' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.allowed_users a
    where a.email = v_email and a.active and a.can_login
  ) then
    raise exception 'accesso negato: utente non autorizzato' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- Admin = profilo collegato a una voce attiva, con accesso e ruolo admin in allowed_users.
-- Togliere can_login a un admin gli toglie subito anche i privilegi lato DB.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join public.allowed_users a on a.email = p.email
    where p.id = (select auth.uid())
      and p.role = 'admin'
      and a.role = 'admin'
      and a.active
      and a.can_login
  );
$$;

-- ---------------------------------------------------------------------------
-- Rubrica per i colleghi: nome, email e calendario delle persone attive (utenti con
-- accesso e colleghi demo). Il tipo restituito cambia: drop e ricreazione.
-- ---------------------------------------------------------------------------

drop function public.list_colleagues();

create function public.list_colleagues()
returns table (email text, full_name text, calendar_id text)
language sql
stable
security definer
set search_path = ''
as $$
  select a.email, a.full_name, a.calendar_id
  from public.allowed_users a
  where a.active
  order by a.full_name, a.email;
$$;

-- ---------------------------------------------------------------------------
-- Privilegi
-- ---------------------------------------------------------------------------

revoke execute on function public.guard_auth_user(), public.is_admin()
  from public, anon, authenticated;
grant execute on function public.is_admin() to authenticated, service_role;

revoke execute on function public.list_colleagues() from public, anon, authenticated, service_role;
grant execute on function public.list_colleagues() to authenticated;

-- Colonne scrivibili dall'admin (sempre soggette alla RLS is_admin()): l'email di una voce
-- resta immutabile, created_by resta impostato dal DB.
revoke insert, update on public.allowed_users from authenticated;
grant insert (email, full_name, role, active, can_login, calendar_id)
  on public.allowed_users to authenticated;
grant update (full_name, role, active, can_login, calendar_id)
  on public.allowed_users to authenticated;
