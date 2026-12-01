import type { EventRequest, Repo } from "@/lib/db/repo";
import { N8nError, type N8nClient } from "@/lib/n8n/client";
import { resolveAttendees, type Colleague, type ResolvedAttendees } from "@/lib/people";
import { findConflicts, type Conflict } from "@/lib/scheduling/conflicts";
import { findFreeSlots } from "@/lib/scheduling/slots";
import type { BusyByPerson, Interval } from "@/lib/scheduling/types";

export type Deps = { repo: Repo; n8n: N8nClient; now: () => Date };
export type User = { id: string; email: string; fullName: string };

const MAX_TITLE = 200;
const MAX_DURATION_MS = 8 * 60 * 60 * 1000;

export const MSG_TIMEOUT = "Il calendario non risponde, riprova tra poco.";
export const MSG_CALENDAR_ERROR = "Errore del calendario, riprova più tardi.";

type Ambiguous = ResolvedAttendees["ambiguous"];

const lower = (s: string) => s.trim().toLowerCase();

export const MSG_SHARED_CALENDAR =
  "Più persone della riunione usano lo stesso calendario: controlla la rubrica.";
export const MSG_ATTENDEE_GONE =
  "Alcuni partecipanti non sono più nella rubrica: crea una nuova proposta.";

/**
 * Calendari delle persone coinvolte. I calendarId servono solo per parlare con n8n:
 * tutto ciò che esce dal service è indicizzato per email.
 */
type Calendars = {
  /** Calendari da leggere: prima il richiedente, poi i partecipanti. */
  ids: string[];
  /** Calendari dei soli partecipanti (invitati di createEvent). */
  attendeeIds: string[];
  /** calendarId → email delle persone che lo usano. */
  owners: Map<string, string[]>;
  /** Partecipanti non (più) nella rubrica attiva. */
  missing: string[];
};

/**
 * `organizerByEmail`: WF2 legge il calendario dell'organizzatore tramite la sua email
 * reale, che quindi va riconosciuta come sua anche se ha un calendar_id diverso.
 */
function mapCalendars(
  user: User,
  colleagues: Colleague[],
  attendeeEmails: string[],
  organizerByEmail = false,
): Calendars {
  const calendarOf = new Map(colleagues.map((c) => [lower(c.email), lower(c.calendarId)]));
  const owners = new Map<string, string[]>();
  const own = (id: string, email: string) => {
    const list = owners.get(id) ?? [];
    if (!list.includes(email)) list.push(email);
    owners.set(id, list);
  };
  const me = lower(user.email);
  const myCalendar = calendarOf.get(me) ?? me;
  own(myCalendar, me);
  if (organizerByEmail) own(me, me);
  const attendeeIds: string[] = [];
  const missing: string[] = [];
  for (const email of attendeeEmails.map(lower)) {
    const id = calendarOf.get(email);
    if (id === undefined) {
      missing.push(email);
      continue;
    }
    own(id, email);
    attendeeIds.push(id);
  }
  return { ids: [myCalendar, ...attendeeIds], attendeeIds, owners, missing };
}

/** Lo stesso calendario per più persone: i loro impegni e inviti non sarebbero distinguibili. */
const sharesCalendar = (c: Calendars) => [...c.owners.values()].some((emails) => emails.length > 1);

/** Occupati per calendarId → occupati per email; id sconosciuti scartati, mai restituiti. */
function busyByEmail(busy: BusyByPerson, owners: Calendars["owners"]): BusyByPerson {
  const out: BusyByPerson = {};
  for (const [id, intervals] of Object.entries(busy)) {
    for (const email of owners.get(lower(id)) ?? []) {
      out[email] = [...(out[email] ?? []), ...intervals];
    }
  }
  return out;
}

function emailsOf(ids: string[], owners: Calendars["owners"]): string[] {
  return [...new Set(ids.flatMap((id) => owners.get(lower(id)) ?? []))];
}

/** FreeBusy sui calendari delle persone, risultato per email. */
async function freeBusyByEmail(deps: Deps, calendars: Calendars, from: Date, to: Date) {
  const { busy, unreadable } = await deps.n8n.freeBusy(calendars.ids, from, to);
  return {
    busy: busyByEmail(busy, calendars.owners),
    unreadable: emailsOf(unreadable, calendars.owners),
  };
}

/** Risolve i nomi in email; il richiedente è sempre incluso in `all` e in `calendars`. */
async function resolve(deps: Deps, user: User, input: string[]) {
  const colleagues = await deps.repo.listColleagues();
  const r = resolveAttendees(input, user.email, colleagues);
  return {
    ...r,
    all: [lower(user.email), ...r.emails],
    calendars: mapCalendars(user, colleagues, r.emails),
  };
}

function auditEntry(user: User, action: string, targetId: string | null, details: Record<string, unknown> = {}) {
  return {
    actorId: user.id,
    actorEmail: user.email,
    action,
    targetType: "event_request",
    targetId,
    details,
  };
}

// ---------------------------------------------------------------- disponibilità

export async function checkAvailability(
  deps: Deps,
  user: User,
  input: { attendees: string[]; from: Date; to: Date },
): Promise<{ busy: BusyByPerson; unreadable: string[]; unknown: string[]; ambiguous: Ambiguous }> {
  const r = await resolve(deps, user, input.attendees);
  if (r.unknown.length > 0 || r.ambiguous.length > 0) {
    return { busy: {}, unreadable: [], unknown: r.unknown, ambiguous: r.ambiguous };
  }
  const { busy, unreadable } = await freeBusyByEmail(deps, r.calendars, input.from, input.to);
  await deps.repo.audit(
    auditEntry(user, "availability_checked", null, { people: r.all.length }),
  );
  return { busy, unreadable, unknown: [], ambiguous: [] };
}

export async function suggestSlots(
  deps: Deps,
  user: User,
  input: { attendees: string[]; durationMinutes: number; from: Date; to: Date },
): Promise<{
  slots: Interval[];
  busy: BusyByPerson;
  unreadable: string[];
  unknown: string[];
  ambiguous: Ambiguous;
}> {
  const r = await resolve(deps, user, input.attendees);
  if (r.unknown.length > 0 || r.ambiguous.length > 0) {
    return { slots: [], busy: {}, unreadable: [], unknown: r.unknown, ambiguous: r.ambiguous };
  }
  const { busy, unreadable } = await freeBusyByEmail(deps, r.calendars, input.from, input.to);
  const { workHours, closures } = await deps.repo.getSettings();
  const slots = findFreeSlots({
    busy,
    from: input.from,
    to: input.to,
    durationMinutes: input.durationMinutes,
    workHours,
    closures,
    now: deps.now(),
  });
  await deps.repo.audit(
    auditEntry(user, "availability_checked", null, { people: r.all.length, suggest: true }),
  );
  return { slots, busy, unreadable, unknown: [], ambiguous: [] };
}

// ------------------------------------------------------------------- proposta

export type ProposeResult =
  | {
      status: "proposed";
      request: EventRequest;
      conflicts: Conflict[];
      unreadable: string[];
    }
  | { status: "invalid_attendees"; unknown: string[]; ambiguous: Ambiguous }
  | { status: "invalid_input"; message: string };

export async function proposeEvent(
  deps: Deps,
  user: User,
  input: { title: string; description?: string; start: Date; end: Date; attendees: string[] },
): Promise<ProposeResult> {
  const title = input.title.trim();
  const invalid = (message: string): ProposeResult => ({ status: "invalid_input", message });
  if (title.length < 1 || title.length > MAX_TITLE) {
    return invalid(`Il titolo deve avere da 1 a ${MAX_TITLE} caratteri.`);
  }
  const startMs = input.start.getTime();
  const endMs = input.end.getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    return invalid("La fine deve essere dopo l'inizio.");
  }
  if (endMs - startMs > MAX_DURATION_MS) return invalid("La durata massima è di 8 ore.");
  if (startMs < deps.now().getTime()) return invalid("L'inizio è già passato.");

  const r = await resolve(deps, user, input.attendees);
  if (r.unknown.length > 0 || r.ambiguous.length > 0) {
    return { status: "invalid_attendees", unknown: r.unknown, ambiguous: r.ambiguous };
  }
  if (r.emails.length === 0) return invalid("Serve almeno un partecipante oltre a te.");
  if (sharesCalendar(r.calendars)) return invalid(MSG_SHARED_CALENDAR);

  const { busy, unreadable } = await freeBusyByEmail(deps, r.calendars, input.start, input.end);
  const conflicts = findConflicts(busy, { start: input.start, end: input.end });

  const request = await deps.repo.insertRequest({
    userId: user.id,
    title,
    description: input.description?.trim() || null,
    startAt: input.start,
    endAt: input.end,
    attendeeEmails: r.emails,
    conflictSnapshot: {
      conflicts: conflicts.map((c) => ({
        email: c.email,
        start: c.start.toISOString(),
        end: c.end.toISOString(),
      })),
      unreadable,
    },
  });
  await deps.repo.audit(
    auditEntry(user, "event_proposed", request.id, {
      attendees: r.emails.length,
      conflicts: conflicts.length,
    }),
  );
  return { status: "proposed", request, conflicts, unreadable };
}

// ------------------------------------------------------------------- conferma

export type ConfirmResult =
  | { status: "confirmed"; htmlLink: string }
  | { status: "conflict"; conflicts: Conflict[] }
  | { status: "error"; message: string };

export async function confirmRequest(
  deps: Deps,
  user: User,
  id: string,
  allowConflict: boolean,
): Promise<ConfirmResult> {
  const error = (message: string): ConfirmResult => ({ status: "error", message });

  const req = await deps.repo.getRequest(id, user.id);
  if (!req) return error("Richiesta non trovata.");
  if (req.startAt.getTime() < deps.now().getTime()) return error("Impossibile confermare: orario già passato.");

  // Invitati = calendari dei partecipanti, risolti ora dalla rubrica attiva: chi è stato
  // disattivato dopo la proposta non viene invitato (la richiesta resta in attesa).
  const calendars = mapCalendars(user, await deps.repo.listColleagues(), req.attendeeEmails, true);
  if (calendars.missing.length > 0) return error(MSG_ATTENDEE_GONE);
  if (sharesCalendar(calendars)) return error(MSG_SHARED_CALENDAR);

  // Unico punto che impedisce il doppio invio: transizione atomica pending → confirming.
  const locked = await deps.repo.transitionRequest(id, user.id, "pending", "confirming");
  if (!locked) {
    const current = await deps.repo.getRequest(id, user.id);
    if (current?.status === "confirming") return error("Richiesta già in conferma.");
    if (current?.status === "confirmed") return error("Richiesta già confermata.");
    return error("La richiesta non è più confermabile.");
  }

  let res: Awaited<ReturnType<N8nClient["createEvent"]>>;
  try {
    res = await deps.n8n.createEvent({
      requestId: locked.id,
      title: locked.title,
      description: locked.description ?? "",
      start: locked.startAt,
      end: locked.endAt,
      organizerEmail: user.email,
      attendeeEmails: calendars.attendeeIds,
      allowConflict,
    });
  } catch (err) {
    const kind = err instanceof N8nError ? err.kind : "unexpected";
    const message = kind === "timeout" ? MSG_TIMEOUT : MSG_CALENDAR_ERROR;
    if (kind === "timeout" || kind === "http") {
      // n8n potrebbe aver comunque creato l'evento: si torna a pending così l'utente riprova
      // sulla stessa richiesta. WF2 è idempotente sul requestId, quindi nessun invito doppio.
      const back = await safely("transition confirming->pending", () =>
        deps.repo.transitionRequest(id, user.id, "confirming", "pending"),
      );
      if (!back) console.error(`[requests] ${id}: rientro a pending dopo ${kind} non riuscito`);
      await safely("audit event_confirm_retryable", () =>
        deps.repo.audit(auditEntry(user, "event_confirm_retryable", id, { phase: "confirm", kind })),
      );
      return error(message);
    }
    await safely("transition failed", () =>
      deps.repo.transitionRequest(id, user.id, "confirming", "failed", { error: message }),
    );
    await safely("audit event_failed", () =>
      deps.repo.audit(auditEntry(user, "event_failed", id, { phase: "confirm", kind })),
    );
    return error(message);
  }

  if (res.status === "conflict") {
    const back = await safely("transition confirming->pending", () =>
      deps.repo.transitionRequest(id, user.id, "confirming", "pending"),
    );
    if (!back) console.error(`[requests] ${id}: rientro a pending dopo conflitto non riuscito`);
    await safely("audit event_conflict_on_confirm", () =>
      deps.repo.audit(auditEntry(user, "event_conflict_on_confirm", id, {})),
    );
    return {
      status: "conflict",
      conflicts: findConflicts(busyByEmail(res.busy, calendars.owners), {
        start: locked.startAt,
        end: locked.endAt,
      }),
    };
  }

  // L'evento Google esiste: da qui in poi nessun errore di persistenza deve diventare un errore per l'utente.
  const saved = await safely("transition confirming->confirmed", () =>
    deps.repo.transitionRequest(id, user.id, "confirming", "confirmed", {
      googleEventId: res.eventId,
      googleEventLink: res.htmlLink,
      confirmedAt: deps.now(),
      error: null,
    }),
  );
  if (!saved) {
    console.error(
      `[requests] ${id}: evento Google ${res.eventId} creato ma non salvato come confermato`,
    );
  }
  await safely("audit confirm", () =>
    deps.repo.audit(
      auditEntry(
        user,
        allowConflict ? "event_confirmed_with_conflict" : "event_confirmed",
        id,
        { allowConflict, hadConflict: allowConflict && hasStoredConflicts(locked.conflictSnapshot) },
      ),
    ),
  );
  return { status: "confirmed", htmlLink: res.htmlLink };
}

/** Esegue un passo di persistenza accessorio: logga e inghiotte l'errore, restituisce null. */
async function safely<T>(what: string, fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch (err) {
    console.error(`[requests] ${what} non riuscito`, err);
    return null;
  }
}

function hasStoredConflicts(snapshot: unknown): boolean {
  const c = (snapshot as { conflicts?: unknown } | null)?.conflicts;
  return Array.isArray(c) && c.length > 0;
}

// ----------------------------------------------------------------- annullamento

export type CancelResult = { status: "cancelled" } | { status: "error"; message: string };

export async function cancelRequest(deps: Deps, user: User, id: string): Promise<CancelResult> {
  const error = (message: string): CancelResult => ({ status: "error", message });

  const req = await deps.repo.getRequest(id, user.id);
  if (!req) return error("Richiesta non trovata.");

  if (req.status === "pending") {
    const done = await deps.repo.transitionRequest(id, user.id, "pending", "cancelled");
    if (!done) return error("La richiesta non è più annullabile.");
  } else if (req.status === "confirmed") {
    if (!req.googleEventId) return error("Evento Google non trovato per questa richiesta.");
    try {
      await deps.n8n.cancelEvent({ requestId: id, googleEventId: req.googleEventId });
    } catch (err) {
      await deps.repo.audit(
        auditEntry(user, "event_failed", id, {
          phase: "cancel",
          kind: err instanceof N8nError ? err.kind : "unexpected",
        }),
      );
      return error(err instanceof N8nError && err.kind === "timeout" ? MSG_TIMEOUT : MSG_CALENDAR_ERROR);
    }
    const done = await deps.repo.transitionRequest(id, user.id, "confirmed", "cancelled");
    if (!done) return error("La richiesta non è più annullabile.");
  } else {
    return error("La richiesta non è annullabile in questo stato.");
  }

  await deps.repo.audit(auditEntry(user, "event_cancelled", id, { from: req.status }));
  return { status: "cancelled" };
}
