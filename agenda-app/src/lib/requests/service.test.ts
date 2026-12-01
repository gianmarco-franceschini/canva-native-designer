import { describe, expect, it, vi, type Mock } from "vitest";
import type { AuditEntry, EventRequest, Repo, RequestStatus } from "@/lib/db/repo";
import { N8nError, type N8nClient } from "@/lib/n8n/client";
import type { Colleague } from "@/lib/people";
import {
  cancelRequest,
  checkAvailability,
  confirmRequest,
  proposeEvent,
  suggestSlots,
  type Deps,
  type User,
} from "./service";

const NOW = new Date("2030-03-04T08:00:00Z"); // lunedì 09:00 a Roma
const user: User = { id: "u1", email: "anna@azienda.it", fullName: "Anna Rossi" };
const colleagues: Colleague[] = [
  { email: "anna@azienda.it", fullName: "Anna Rossi", calendarId: "anna@azienda.it" },
  { email: "giulia@azienda.it", fullName: "Giulia Bianchi", calendarId: "giulia@azienda.it" },
  { email: "marco@azienda.it", fullName: "Marco Verdi", calendarId: "marco@azienda.it" },
  { email: "marco2@azienda.it", fullName: "Marco Neri", calendarId: "marco2@azienda.it" },
];
const start = new Date("2030-03-05T09:00:00Z");
const end = new Date("2030-03-05T10:00:00Z");

function fakeRepo(people: Colleague[]) {
  const rows = new Map<string, EventRequest>();
  const audits: AuditEntry[] = [];
  let seq = 0;
  const repo: Repo = {
    listColleagues: async () => people,
    getSettings: async () => ({
      workHours: {
        days: [1, 2, 3, 4, 5],
        ranges: [
          { from: "09:00", to: "13:00" },
          { from: "14:00", to: "18:00" },
        ],
      },
      closures: [],
    }),
    insertRequest: async (r) => {
      const row: EventRequest = {
        ...r,
        id: `req-${++seq}`,
        status: "pending",
        googleEventId: null,
        googleEventLink: null,
        createdAt: NOW,
        confirmedAt: null,
        error: null,
      };
      rows.set(row.id, row);
      return { ...row };
    },
    getRequest: async (id, userId) => {
      const row = rows.get(id);
      return row && row.userId === userId ? { ...row } : null;
    },
    // Check-and-set in un solo passo sincrono: emula l'UPDATE condizionale.
    transitionRequest(id, userId, from: RequestStatus, to: RequestStatus, patch = {}) {
      const row = rows.get(id);
      if (!row || row.userId !== userId || row.status !== from) return Promise.resolve(null);
      const next = { ...row, ...patch, status: to };
      rows.set(id, next);
      return Promise.resolve({ ...next });
    },
    createConversation: async () => {
      throw new Error("unused");
    },
    appendMessage: async () => {},
    countUserMessagesSince: async () => 0,
    audit: async (e) => {
      audits.push(e);
    },
  };
  return { repo, rows, audits };
}

function setup(overrides: Partial<N8nClient> = {}, people: Colleague[] = colleagues) {
  const { repo, rows, audits } = fakeRepo(people);
  const n8n: Record<keyof N8nClient, Mock> = {
    freeBusy: vi.fn(async (emails: string[]) => ({
      busy: Object.fromEntries(emails.map((e) => [e, []])),
      unreadable: [] as string[],
    })),
    createEvent: vi.fn(async () => ({
      status: "created" as const,
      eventId: "g1",
      htmlLink: "https://cal/g1",
    })),
    cancelEvent: vi.fn(async () => ({ status: "cancelled" as const })),
    ...(overrides as Partial<Record<keyof N8nClient, Mock>>),
  };
  const deps: Deps = { repo, n8n: n8n as unknown as N8nClient, now: () => NOW };
  return { deps, repo, rows, audits, n8n };
}

const proposal = { title: "Sync", start, end, attendees: ["Giulia"] };

async function proposed(s: ReturnType<typeof setup>) {
  const r = await proposeEvent(s.deps, user, proposal);
  if (r.status !== "proposed") throw new Error("expected proposed");
  return r.request;
}

describe("proposeEvent", () => {
  it("non crea l'evento e salva i conflitti di Giulia", async () => {
    const s = setup({
      freeBusy: vi.fn(async (emails: string[]) => ({
        busy: Object.fromEntries(
          emails.map((e) => [
            e,
            e === "giulia@azienda.it"
              ? [{ start: new Date("2030-03-05T09:30:00Z"), end: new Date("2030-03-05T11:00:00Z") }]
              : [],
          ]),
        ),
        unreadable: [],
      })),
    });
    const r = await proposeEvent(s.deps, user, proposal);
    expect(r.status).toBe("proposed");
    if (r.status !== "proposed") return;
    expect(s.n8n.createEvent).not.toHaveBeenCalled();
    expect(r.conflicts).toHaveLength(1);
    expect(r.conflicts[0].email).toBe("giulia@azienda.it");
    expect(r.request.status).toBe("pending");
    expect(r.request.attendeeEmails).toEqual(["giulia@azienda.it"]);
    expect(r.request.conflictSnapshot).toEqual({
      conflicts: [
        {
          email: "giulia@azienda.it",
          start: "2030-03-05T09:30:00.000Z",
          end: "2030-03-05T11:00:00.000Z",
        },
      ],
      unreadable: [],
    });
    expect(s.n8n.freeBusy.mock.calls[0][0].sort()).toEqual(["anna@azienda.it", "giulia@azienda.it"]);
    expect(s.audits.map((a) => a.action)).toEqual(["event_proposed"]);
  });

  it("segnala partecipanti ignoti o ambigui senza chiamare n8n né salvare", async () => {
    const s = setup();
    const r = await proposeEvent(s.deps, user, { ...proposal, attendees: ["Marco", "Pippo"] });
    expect(r.status).toBe("invalid_attendees");
    if (r.status !== "invalid_attendees") return;
    expect(r.unknown).toEqual(["Pippo"]);
    expect(r.ambiguous).toHaveLength(1);
    expect(s.n8n.freeBusy).not.toHaveBeenCalled();
    expect(s.rows.size).toBe(0);
  });

  it.each([
    ["titolo vuoto", { title: "   " }],
    ["titolo lungo", { title: "x".repeat(201) }],
    ["fine prima dell'inizio", { end: new Date("2030-03-05T08:00:00Z") }],
    ["più di 8 ore", { end: new Date("2030-03-05T18:00:00Z") }],
    ["inizio nel passato", { start: new Date("2030-03-04T07:00:00Z"), end }],
    ["nessun partecipante", { attendees: [] }],
  ])("rifiuta input non valido: %s", async (_n, patch) => {
    const s = setup();
    const r = await proposeEvent(s.deps, user, { ...proposal, ...patch });
    expect(r.status).toBe("invalid_input");
    expect(s.n8n.freeBusy).not.toHaveBeenCalled();
    expect(s.rows.size).toBe(0);
  });
});

describe("checkAvailability / suggestSlots", () => {
  it("include sempre il richiedente", async () => {
    const s = setup();
    const r = await checkAvailability(s.deps, user, {
      attendees: ["giulia@azienda.it"],
      from: start,
      to: end,
    });
    expect(Object.keys(r.busy).sort()).toEqual(["anna@azienda.it", "giulia@azienda.it"]);
    expect(s.audits.map((a) => a.action)).toEqual(["availability_checked"]);
  });

  it("non chiama n8n se ci sono ignoti", async () => {
    const s = setup();
    const r = await checkAvailability(s.deps, user, { attendees: ["Pippo"], from: start, to: end });
    expect(r.unknown).toEqual(["Pippo"]);
    expect(s.n8n.freeBusy).not.toHaveBeenCalled();
  });

  it("propaga N8nError", async () => {
    const s = setup({ freeBusy: vi.fn().mockRejectedValue(new N8nError("timeout", "x")) });
    await expect(
      checkAvailability(s.deps, user, { attendees: ["Giulia"], from: start, to: end }),
    ).rejects.toBeInstanceOf(N8nError);
  });

  it("suggerisce slot liberi evitando gli occupati", async () => {
    const s = setup({
      freeBusy: vi.fn(async (emails: string[]) => ({
        busy: Object.fromEntries(
          emails.map((e) => [
            e,
            [{ start: new Date("2030-03-05T08:00:00Z"), end: new Date("2030-03-05T09:00:00Z") }],
          ]),
        ),
        unreadable: [],
      })),
    });
    const r = await suggestSlots(s.deps, user, {
      attendees: ["Giulia"],
      durationMinutes: 60,
      from: new Date("2030-03-05T08:00:00Z"),
      to: new Date("2030-03-05T17:00:00Z"),
    });
    expect(r.slots.length).toBeGreaterThan(0);
    expect(r.slots[0].start.toISOString()).toBe("2030-03-05T09:00:00.000Z");
    // Restituisce anche gli occupati (solo intervalli) per la timeline di "Nuova riunione".
    expect(Object.keys(r.busy).sort()).toEqual(["anna@azienda.it", "giulia@azienda.it"]);
  });
});

describe("confirmRequest", () => {
  it("conferma, salva i dati Google e scrive l'audit", async () => {
    const s = setup();
    const req = await proposed(s);
    const r = await confirmRequest(s.deps, user, req.id, false);
    expect(r).toEqual({ status: "confirmed", htmlLink: "https://cal/g1" });
    const row = s.rows.get(req.id)!;
    expect(row.status).toBe("confirmed");
    expect(row.googleEventId).toBe("g1");
    expect(s.n8n.createEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        requestId: req.id,
        organizerEmail: "anna@azienda.it",
        attendeeEmails: ["giulia@azienda.it"],
        allowConflict: false,
      }),
    );
    expect(s.audits.at(-1)?.action).toBe("event_confirmed");
  });

  it("richiesta di un altro utente: errore e nessuna chiamata n8n", async () => {
    const s = setup();
    const req = await proposed(s);
    const r = await confirmRequest(s.deps, { ...user, id: "u2" }, req.id, false);
    expect(r.status).toBe("error");
    expect(s.n8n.createEvent).not.toHaveBeenCalled();
  });

  it("doppio clic: createEvent una sola volta", async () => {
    const s = setup();
    const req = await proposed(s);
    const [a, b] = await Promise.all([
      confirmRequest(s.deps, user, req.id, false),
      confirmRequest(s.deps, user, req.id, false),
    ]);
    expect(s.n8n.createEvent).toHaveBeenCalledTimes(1);
    const results = [a, b];
    expect(results.filter((x) => x.status === "confirmed")).toHaveLength(1);
    const err = results.find((x) => x.status === "error");
    expect(err).toMatchObject({ status: "error", message: expect.stringContaining("già in conferma") });
  });

  it("orario già passato: errore, nessuna chiamata, stato invariato", async () => {
    const s = setup();
    const req = await proposed(s);
    const late: Deps = { ...s.deps, now: () => new Date("2030-03-05T09:30:00Z") };
    const r = await confirmRequest(late, user, req.id, false);
    expect(r).toMatchObject({ status: "error", message: expect.stringContaining("orario già passato") });
    expect(s.n8n.createEvent).not.toHaveBeenCalled();
    expect(s.rows.get(req.id)!.status).toBe("pending");
  });

  it("conflitto da n8n: torna pending e restituisce i conflitti", async () => {
    const s = setup({
      createEvent: vi.fn(async () => ({
        status: "conflict" as const,
        busy: {
          "giulia@azienda.it": [
            { start: new Date("2030-03-05T09:00:00Z"), end: new Date("2030-03-05T10:00:00Z") },
          ],
        },
      })),
    });
    const req = await proposed(s);
    const r = await confirmRequest(s.deps, user, req.id, false);
    expect(r.status).toBe("conflict");
    if (r.status !== "conflict") return;
    expect(r.conflicts).toHaveLength(1);
    expect(s.rows.get(req.id)!.status).toBe("pending");
  });

  it("allowConflict=true passa a n8n e l'audit lo riporta", async () => {
    const s = setup();
    const req = await proposed(s);
    await confirmRequest(s.deps, user, req.id, true);
    expect(s.n8n.createEvent).toHaveBeenCalledWith(expect.objectContaining({ allowConflict: true }));
    expect(s.audits.at(-1)?.action).toBe("event_confirmed_with_conflict");
  });

  it("timeout n8n: torna pending (riprovabile) con messaggio italiano", async () => {
    const s = setup({ createEvent: vi.fn().mockRejectedValue(new N8nError("timeout", "t")) });
    const req = await proposed(s);
    const r = await confirmRequest(s.deps, user, req.id, false);
    expect(r).toEqual({ status: "error", message: "Il calendario non risponde, riprova tra poco." });
    expect(s.rows.get(req.id)!.status).toBe("pending");
    expect(s.audits.at(-1)).toMatchObject({
      action: "event_confirm_retryable",
      targetId: req.id,
      details: { kind: "timeout" },
    });
    expect(s.audits.some((a) => a.action === "event_failed")).toBe(false);
  });

  it("errore HTTP n8n: torna pending con messaggio generico", async () => {
    const s = setup({ createEvent: vi.fn().mockRejectedValue(new N8nError("http", "500")) });
    const req = await proposed(s);
    const r = await confirmRequest(s.deps, user, req.id, false);
    expect(r).toEqual({ status: "error", message: "Errore del calendario, riprova più tardi." });
    expect(s.rows.get(req.id)!.status).toBe("pending");
    expect(s.audits.at(-1)).toMatchObject({
      action: "event_confirm_retryable",
      details: { kind: "http" },
    });
  });

  it("riprova dopo timeout: createEvent con lo stesso requestId e conferma", async () => {
    const createEvent = vi
      .fn()
      .mockRejectedValueOnce(new N8nError("timeout", "t"))
      .mockResolvedValueOnce({ status: "created", eventId: "g1", htmlLink: "https://cal/g1" });
    const s = setup({ createEvent });
    const req = await proposed(s);
    const first = await confirmRequest(s.deps, user, req.id, false);
    expect(first.status).toBe("error");
    const second = await confirmRequest(s.deps, user, req.id, false);
    expect(second).toEqual({ status: "confirmed", htmlLink: "https://cal/g1" });
    expect(createEvent).toHaveBeenCalledTimes(2);
    expect(createEvent.mock.calls[0][0].requestId).toBe(req.id);
    expect(createEvent.mock.calls[1][0].requestId).toBe(req.id);
    expect(s.rows.get(req.id)!.status).toBe("confirmed");
  });

  it("risposta n8n non valida: stato failed (terminale)", async () => {
    const s = setup({
      createEvent: vi.fn().mockRejectedValue(new N8nError("invalid_response", "bad")),
    });
    const req = await proposed(s);
    const r = await confirmRequest(s.deps, user, req.id, false);
    expect(r).toEqual({ status: "error", message: "Errore del calendario, riprova più tardi." });
    const row = s.rows.get(req.id)!;
    expect(row.status).toBe("failed");
    expect(row.error).toBe("Errore del calendario, riprova più tardi.");
    expect(s.audits.at(-1)?.action).toBe("event_failed");
  });
});

describe("confirmRequest persistenza e casi limite", () => {
  it("persistenza che lancia dopo createEvent: resta confirmed, nessun event_failed", async () => {
    const s = setup();
    const req = await proposed(s);
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const orig = s.repo.transitionRequest.bind(s.repo);
    s.repo.transitionRequest = (id, uid, from, to, patch) =>
      to === "confirmed" ? Promise.reject(new Error("db down")) : orig(id, uid, from, to, patch);
    s.repo.audit = async (e) => {
      if (e.action.startsWith("event_confirmed")) throw new Error("audit down");
      s.audits.push(e);
    };
    const r = await confirmRequest(s.deps, user, req.id, false);
    expect(r).toEqual({ status: "confirmed", htmlLink: "https://cal/g1" });
    expect(s.audits.some((a) => a.action === "event_failed")).toBe(false);
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });

  it("richiesta già confermata: errore 'già confermata'", async () => {
    const s = setup();
    const req = await proposed(s);
    await confirmRequest(s.deps, user, req.id, false);
    const r = await confirmRequest(s.deps, user, req.id, false);
    expect(r).toMatchObject({ status: "error", message: expect.stringContaining("già confermata") });
    expect(s.n8n.createEvent).toHaveBeenCalledTimes(1);
  });

  it("conflitto n8n: audit event_conflict_on_confirm", async () => {
    const s = setup({
      createEvent: vi.fn(async () => ({ status: "conflict" as const, busy: {} })),
    });
    const req = await proposed(s);
    await confirmRequest(s.deps, user, req.id, false);
    expect(s.audits.at(-1)?.action).toBe("event_conflict_on_confirm");
  });

  it("suggestSlots con ignoti: nessuna chiamata n8n", async () => {
    const s = setup();
    const r = await suggestSlots(s.deps, user, {
      attendees: ["Pippo"],
      durationMinutes: 30,
      from: start,
      to: end,
    });
    expect(r.unknown).toEqual(["Pippo"]);
    expect(r.slots).toEqual([]);
    expect(s.n8n.freeBusy).not.toHaveBeenCalled();
  });
});

describe("cancelRequest", () => {
  it("pending: annulla senza n8n", async () => {
    const s = setup();
    const req = await proposed(s);
    expect(await cancelRequest(s.deps, user, req.id)).toEqual({ status: "cancelled" });
    expect(s.rows.get(req.id)!.status).toBe("cancelled");
    expect(s.n8n.cancelEvent).not.toHaveBeenCalled();
    expect(s.audits.at(-1)?.action).toBe("event_cancelled");
  });

  it("confirmed: cancella su Google poi annulla", async () => {
    const s = setup();
    const req = await proposed(s);
    await confirmRequest(s.deps, user, req.id, false);
    expect(await cancelRequest(s.deps, user, req.id)).toEqual({ status: "cancelled" });
    expect(s.n8n.cancelEvent).toHaveBeenCalledWith({ requestId: req.id, googleEventId: "g1" });
    expect(s.rows.get(req.id)!.status).toBe("cancelled");
  });

  it("confirmed ma n8n fallisce: resta confirmed, errore", async () => {
    const s = setup();
    const req = await proposed(s);
    await confirmRequest(s.deps, user, req.id, false);
    s.n8n.cancelEvent.mockRejectedValueOnce(new N8nError("timeout", "t"));
    const r = await cancelRequest(s.deps, user, req.id);
    expect(r.status).toBe("error");
    expect(s.rows.get(req.id)!.status).toBe("confirmed");
  });

  it("già cancellata o altrui: errore", async () => {
    const s = setup();
    const req = await proposed(s);
    await cancelRequest(s.deps, user, req.id);
    expect((await cancelRequest(s.deps, user, req.id)).status).toBe("error");
    expect((await cancelRequest(s.deps, { ...user, id: "u2" }, req.id)).status).toBe("error");
  });
});

// ------------------------------------------------- colleghi demo (calendari secondari)

describe("colleghi collegati a un calendario", () => {
  const AULA_CAL = "aula123@group.calendar.google.com";
  const aula: Colleague = { email: "demo+aula@agenda.local", fullName: "Aula Riunioni", calendarId: AULA_CAL };
  const people = [...colleagues, aula];
  const aulaBusy = [{ start: new Date("2030-03-05T09:15:00Z"), end: new Date("2030-03-05T09:45:00Z") }];
  /** FreeBusy finto: risponde per calendarId, come fa n8n. */
  const fbByCalendar = (busy: Record<string, typeof aulaBusy>, unreadable: string[] = []) =>
    vi.fn(async (ids: string[]) => ({
      busy: Object.fromEntries(ids.map((id) => [id, busy[id] ?? []])),
      unreadable: ids.filter((id) => unreadable.includes(id)),
    }));
  const noCalendarIds = (value: unknown) =>
    expect(JSON.stringify(value)).not.toContain("group.calendar.google.com");

  it("proposeEvent: freeBusy riceve i calendarId; conflitti e snapshot restituiti per email", async () => {
    const s = setup({ freeBusy: fbByCalendar({ [AULA_CAL]: aulaBusy }) }, people);
    const r = await proposeEvent(s.deps, user, { ...proposal, attendees: ["Aula Riunioni", "Giulia"] });
    expect(r.status).toBe("proposed");
    if (r.status !== "proposed") return;
    expect(s.n8n.freeBusy.mock.calls[0][0]).toEqual(["anna@azienda.it", AULA_CAL, "giulia@azienda.it"]);
    expect(r.conflicts).toEqual([{ email: "demo+aula@agenda.local", ...aulaBusy[0] }]);
    expect(r.request.attendeeEmails).toEqual(["demo+aula@agenda.local", "giulia@azienda.it"]);
    expect(r.request.conflictSnapshot).toEqual({
      conflicts: [
        {
          email: "demo+aula@agenda.local",
          start: "2030-03-05T09:15:00.000Z",
          end: "2030-03-05T09:45:00.000Z",
        },
      ],
      unreadable: [],
    });
    noCalendarIds(r);
  });

  it("calendario illeggibile: unreadable riporta l'email della persona", async () => {
    const s = setup({ freeBusy: fbByCalendar({}, [AULA_CAL]) }, people);
    const r = await checkAvailability(s.deps, user, { attendees: ["Aula"], from: start, to: end });
    expect(r.unreadable).toEqual(["demo+aula@agenda.local"]);
    expect(Object.keys(r.busy).sort()).toEqual(["anna@azienda.it", "demo+aula@agenda.local"]);
    noCalendarIds(r);
  });

  it("checkAvailability / suggestSlots: occupati indicizzati per email, slot calcolati sul calendario", async () => {
    const s = setup({ freeBusy: fbByCalendar({ [AULA_CAL]: aulaBusy }) }, people);
    const a = await checkAvailability(s.deps, user, { attendees: ["Aula"], from: start, to: end });
    expect(a.busy).toEqual({ "anna@azienda.it": [], "demo+aula@agenda.local": aulaBusy });
    noCalendarIds(a);

    const r = await suggestSlots(s.deps, user, {
      attendees: ["demo+aula@agenda.local"],
      durationMinutes: 30,
      from: new Date("2030-03-05T09:00:00Z"),
      to: new Date("2030-03-05T10:30:00Z"),
    });
    expect(s.n8n.freeBusy.mock.calls[1][0]).toEqual(["anna@azienda.it", AULA_CAL]);
    // 09:00 e 09:30 si sovrappongono all'impegno dell'aula (09:15–09:45): primo slot alle 10:00.
    expect(r.slots.map((x) => x.start.toISOString())).toEqual(["2030-03-05T10:00:00.000Z"]);
    expect(Object.keys(r.busy).sort()).toEqual(["anna@azienda.it", "demo+aula@agenda.local"]);
    noCalendarIds(r);
  });

  it("il richiedente con calendar_id: letto sul suo calendario, restituito con la sua email", async () => {
    const MY_CAL = "anna-cal@group.calendar.google.com";
    const me = { ...colleagues[0], calendarId: MY_CAL };
    const s = setup({ freeBusy: fbByCalendar({ [MY_CAL]: aulaBusy }) }, [me, ...colleagues.slice(1)]);
    const r = await proposeEvent(s.deps, user, proposal);
    if (r.status !== "proposed") throw new Error("expected proposed");
    expect(s.n8n.freeBusy.mock.calls[0][0]).toEqual([MY_CAL, "giulia@azienda.it"]);
    expect(r.conflicts.map((c) => c.email)).toEqual(["anna@azienda.it"]);
  });

  it("confirmRequest: invitati = calendarId, organizzatore = email reale; conflitti per email", async () => {
    const s = setup(
      {
        createEvent: vi.fn(async () => ({
          status: "conflict" as const,
          busy: { [AULA_CAL]: aulaBusy, "anna@azienda.it": aulaBusy },
        })),
      },
      people,
    );
    const p = await proposeEvent(s.deps, user, { ...proposal, attendees: ["Aula", "Giulia"] });
    if (p.status !== "proposed") throw new Error("expected proposed");
    const r = await confirmRequest(s.deps, user, p.request.id, false);
    expect(s.n8n.createEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        organizerEmail: "anna@azienda.it",
        attendeeEmails: [AULA_CAL, "giulia@azienda.it"],
      }),
    );
    expect(r.status).toBe("conflict");
    if (r.status !== "conflict") return;
    expect(r.conflicts.map((c) => c.email).sort()).toEqual(["anna@azienda.it", "demo+aula@agenda.local"]);
    noCalendarIds(r);
  });

  it("due persone con lo stesso calendario: proposta rifiutata senza chiamare n8n", async () => {
    const twin: Colleague = { email: "demo+bis@agenda.local", fullName: "Aula Bis", calendarId: AULA_CAL };
    const s = setup({}, [...people, twin]);
    const r = await proposeEvent(s.deps, user, { ...proposal, attendees: ["Aula Riunioni", "Aula Bis"] });
    expect(r).toMatchObject({ status: "invalid_input", message: expect.stringContaining("calendario") });
    expect(s.n8n.freeBusy).not.toHaveBeenCalled();
    expect(s.rows.size).toBe(0);
  });

  it("collega con il calendario del richiedente: proposta rifiutata", async () => {
    const mine: Colleague = { email: "demo+io@agenda.local", fullName: "Specchio", calendarId: "anna@azienda.it" };
    const s = setup({}, [...colleagues, mine]);
    const r = await proposeEvent(s.deps, user, { ...proposal, attendees: ["Specchio"] });
    expect(r.status).toBe("invalid_input");
    expect(s.n8n.freeBusy).not.toHaveBeenCalled();
  });

  it("collega disattivato: escluso da rubrica e slot (ignoto), nessuna chiamata n8n", async () => {
    // list_colleagues() restituisce solo le righe attive: il collega disattivato non c'è.
    const s = setup({}, colleagues);
    const a = await suggestSlots(s.deps, user, {
      attendees: ["Aula Riunioni"],
      durationMinutes: 30,
      from: start,
      to: end,
    });
    expect(a).toMatchObject({ slots: [], busy: {}, unknown: ["Aula Riunioni"] });
    const p = await proposeEvent(s.deps, user, { ...proposal, attendees: ["demo+aula@agenda.local"] });
    expect(p).toMatchObject({ status: "invalid_attendees", unknown: ["demo+aula@agenda.local"] });
    expect(s.n8n.freeBusy).not.toHaveBeenCalled();
  });

  it("collega disattivato dopo la proposta: conferma rifiutata, nessun invito, resta pending", async () => {
    const s = setup({}, people);
    const p = await proposeEvent(s.deps, user, { ...proposal, attendees: ["Aula", "Giulia"] });
    if (p.status !== "proposed") throw new Error("expected proposed");
    s.repo.listColleagues = async () => colleagues;
    const r = await confirmRequest(s.deps, user, p.request.id, false);
    expect(r).toMatchObject({ status: "error", message: expect.stringContaining("rubrica") });
    expect(s.n8n.createEvent).not.toHaveBeenCalled();
    expect(s.rows.get(p.request.id)!.status).toBe("pending");
  });
});
