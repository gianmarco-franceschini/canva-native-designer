/**
 * Regole di accesso: account Google (anche personale) presente nell'elenco `allowed_users`,
 * attivo e con `can_login`. Nessun controllo di dominio né del claim `hd`. Funzioni pure,
 * senza dipendenze dal runtime: usate dal callback OAuth e da `requireUser`.
 */

/** Forma minima dell'utente Supabase che serve al controllo (compatibile con `User`). */
export type GoogleUserLike = {
  email?: string;
  app_metadata?: { provider?: unknown };
};

/** Colonne di `allowed_users` che decidono l'accesso. */
export type AllowedUserAccess = { active?: unknown; can_login?: unknown };

/** Una sola `@`, parte locale e dominio non vuoti, nessuno spazio. */
function isWellFormedEmail(email: string | undefined): email is string {
  if (!email || /\s/.test(email)) return false;
  const parts = email.split("@");
  return parts.length === 2 && parts[0].length > 0 && parts[1].length > 0;
}

/**
 * Utente autenticato da Supabase con il provider `google` (email verificata da Google,
 * non dichiarata dal client) e con un'email ben formata. Non dice nulla sull'elenco.
 */
export function isGoogleUser(user: GoogleUserLike): boolean {
  return user.app_metadata?.provider === "google" && isWellFormedEmail(user.email);
}

/**
 * Utente ammesso: Google (vedi `isGoogleUser`) e voce di `allowed_users` per la sua email
 * attiva e con accesso (`can_login`). Un collega demo (`can_login = false`) è rifiutato
 * anche se qualcuno crea un account Google con quell'email.
 */
export function isAllowedGoogleUser(
  user: GoogleUserLike,
  allowedRow: AllowedUserAccess | null | undefined,
): boolean {
  return (
    isGoogleUser(user) &&
    allowedRow != null &&
    allowedRow.active === true &&
    allowedRow.can_login === true
  );
}
