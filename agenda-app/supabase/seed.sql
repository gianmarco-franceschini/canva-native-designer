-- Dati iniziali. Sostituire l'email del primo admin (un account Google, anche Gmail)
-- prima del deploy: l'accesso è consentito solo alle email attive in allowed_users.
-- work_hours = DEFAULT_WORK_HOURS (src/lib/scheduling/types.ts).
insert into public.app_settings (id, work_hours)
values (
  1,
  '{"days":[1,2,3,4,5],"ranges":[{"from":"09:00","to":"13:00"},{"from":"14:00","to":"18:00"}]}'::jsonb
)
on conflict (id) do nothing;

insert into public.allowed_users (email, full_name, role)
values ('admin@example.com', 'Amministratore', 'admin')
on conflict (email) do nothing;
