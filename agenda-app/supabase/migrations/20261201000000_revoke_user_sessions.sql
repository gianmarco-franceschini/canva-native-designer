-- Revoca delle sessioni di un utente disattivato dall'admin. L'API admin di Supabase
-- (`auth.admin.signOut`) richiede il JWT dell'utente: qui si cancellano direttamente le
-- sue sessioni (i refresh token seguono in cascata), così i token in circolazione non
-- vengono più accettati da Supabase Auth. Eseguibile solo da service_role.

create function public.revoke_user_sessions(p_user_id uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from auth.sessions where user_id = p_user_id;
$$;

revoke execute on function public.revoke_user_sessions(uuid) from public, anon, authenticated;
grant execute on function public.revoke_user_sessions(uuid) to service_role;
