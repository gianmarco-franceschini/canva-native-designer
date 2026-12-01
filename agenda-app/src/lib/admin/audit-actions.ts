/** Azioni registrate in `audit_log` con l'etichetta mostrata nel registro attività. */
export const AUDIT_ACTION_LABELS: Record<string, string> = {
  login_denied: "Accesso negato",
  availability_checked: "Controllo disponibilità",
  event_proposed: "Proposta creata",
  event_confirmed: "Riunione confermata",
  event_confirmed_with_conflict: "Confermata con conflitto",
  event_conflict_on_confirm: "Conflitto alla conferma",
  event_cancelled: "Riunione annullata",
  event_failed: "Errore del calendario",
  event_confirm_retryable: "Conferma da riprovare",
  colleagues_listed: "Elenco colleghi consultato",
  chat_message: "Messaggio all'assistente",
  user_added: "Utente aggiunto",
  demo_colleague_added: "Collega demo aggiunto",
  user_deactivated: "Utente disattivato",
  user_reactivated: "Utente riattivato",
  user_role_changed: "Ruolo modificato",
  work_hours_updated: "Orario modificato",
  closure_added: "Chiusura aggiunta",
  closure_removed: "Chiusura rimossa",
};

/** Azione valida per il filtro del registro, altrimenti null (= tutte). */
export function parseAuditFilter(value: unknown): string | null {
  return typeof value === "string" && Object.hasOwn(AUDIT_ACTION_LABELS, value) ? value : null;
}

/** Azioni evidenziate come problemi nel registro. */
export const ALERT_ACTIONS = new Set(["login_denied", "event_failed", "event_confirm_retryable"]);
