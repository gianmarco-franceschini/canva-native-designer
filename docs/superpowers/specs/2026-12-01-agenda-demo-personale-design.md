# Agenda — modalità demo personale (modifica alla Fase 1)

Data: 2026-12-01 · Stato: approvata dall'utente in chat ("ok faccio come mi proponi")
Modifica: `2026-11-26-agenda-aziendale-design.md`

## Perché
L'utente non lavora in un'azienda: il progetto è una **demo personale** da mostrare dal proprio computer
(portfolio/colloqui). Non esiste Google Workspace: niente dominio aziendale, niente claim `hd`,
niente account `agenda@`, niente colleghi reali.

## Cosa cambia
1. **Accesso per elenco, non per dominio.**
   - Si entra con un account Google (anche Gmail personale) **solo** se l'email è attiva in `allowed_users`
     con `can_login = true`.
   - Eliminati: controllo dominio (DB guard, trigger su `allowed_users`, `isAllowedEmail` per dominio,
     verifica in `addAllowedUser`), controllo claim `hd`, variabile `ALLOWED_DOMAIN`,
     `app_settings.allowed_domain`, parametro `hd` nel login.
   - Restano: solo provider Google, utente attivo ricontrollato a ogni richiesta, divieto cambio email,
     sessioni revocate alla disattivazione.
   - Protezione aggiuntiva (Task 10): app OAuth Google in modalità **Testing** con l'elenco "test users".
2. **Colleghi collegati a calendari.**
   - `allowed_users` diventa la rubrica delle persone: nuove colonne `calendar_id text` (se nullo si usa
     l'email) e `can_login boolean default true`.
   - Un "collega demo" ha `can_login = false` e `calendar_id` = ID di un calendario secondario
     dell'utente (es. `...@group.calendar.google.com`).
   - Disponibilità (freebusy) e invitati dell'evento usano il **calendar_id** risolto; l'interfaccia mostra
     sempre il nome. L'email resta l'identificativo interno.
   - L'amministratore può aggiungere un collega demo indicando nome + ID calendario (senza accesso).
3. **Calendario principale** = un calendario "Agenda demo" nell'account Google dell'utente
   (stessa variabile n8n `AGENDA_SHARED_CALENDAR_ID`); credenziale n8n sull'account personale.

## Approcci considerati
- **Calendari "finti colleghi" nell'account dell'utente (scelto):** demo realistica con Google vero,
  nessun'altra persona coinvolta.
- Calendario simulato dentro l'app senza Google/n8n: più semplice ma perde l'integrazione n8n richiesta.
- Più account Gmail reali che condividono il libero/occupato: richiede altre persone, fuori scopo per una demo.

## Invariati
Tutti gli anti-obiettivi della spec originale (conferma esplicita, solo libero/occupato, nessuna chiave
nel browser), conflitti solo sui calendari dei partecipanti, n8n unico ponte verso Google.

## Lasciato al costruttore
Nomi delle migrazioni, dettagli UI del form "Aggiungi collega demo". Da verificare dal vivo (Task 10):
che un ID di calendario secondario accettato come invitato faccia comparire l'evento su quel calendario;
in caso contrario WF2 crea l'evento solo sul calendario principale e i colleghi demo non vengono invitati.
