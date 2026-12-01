import { beforeEach, describe, expect, it, vi } from "vitest";
import { N8nError } from "@/lib/n8n/client";
import { MSG_TIMEOUT } from "@/lib/requests/service";

const m = vi.hoisted(() => ({
  requireUser: vi.fn(),
  propose: vi.fn(),
  deps: {
    repo: {
      listColleagues: async () => [
        { email: "giulia@azienda.it", fullName: "Giulia Bianchi", calendarId: "giulia@azienda.it" },
      ],
    },
  },
}));

vi.mock("@/lib/auth/session", () => ({ requireUser: m.requireUser }));
vi.mock("@/lib/requests/deps", () => ({ createRequestDeps: async () => m.deps }));
vi.mock("@/lib/requests/service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/requests/service")>()),
  proposeEvent: m.propose,
}));

const { proposeMeeting } = await import("./actions");

const user = { id: "u1", email: "anna@azienda.it", fullName: "Anna Rossi", role: "user" };
const input = {
  title: "Budget",
  start: "2030-03-05T10:00:00+01:00",
  end: "2030-03-05T11:00:00+01:00",
  attendees: ["giulia@azienda.it"],
};

beforeEach(() => {
  m.requireUser.mockReset().mockResolvedValue(user);
  m.propose.mockReset();
});

describe("proposeMeeting", () => {
  it("senza sessione valida non registra nulla", async () => {
    m.requireUser.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(proposeMeeting(input)).rejects.toThrow("NEXT_REDIRECT");
    expect(m.propose).not.toHaveBeenCalled();
  });

  it("dati non validi → errore senza chiamare il servizio", async () => {
    const r = await proposeMeeting({ ...input, attendees: ["Giulia"] });
    expect(r).toEqual({ ok: false, error: "Dati della riunione non validi." });
    expect(m.propose).not.toHaveBeenCalled();
  });

  it("restituisce la proposta per la scheda di conferma", async () => {
    m.propose.mockResolvedValue({
      status: "proposed",
      request: {
        id: "r1",
        title: "Budget",
        startAt: new Date("2030-03-05T09:00:00Z"),
        endAt: new Date("2030-03-05T10:00:00Z"),
        attendeeEmails: ["giulia@azienda.it"],
      },
      conflicts: [],
      unreadable: [],
    });
    const r = await proposeMeeting(input);
    expect(r).toEqual({
      ok: true,
      proposal: {
        requestId: "r1",
        title: "Budget",
        start: "2030-03-05T10:00:00.000+01:00",
        end: "2030-03-05T11:00:00.000+01:00",
        attendees: [{ email: "giulia@azienda.it", name: "Giulia Bianchi" }],
        conflicts: [],
        unreadable: [],
      },
    });
    expect(m.propose).toHaveBeenCalledWith(m.deps, user, {
      title: "Budget",
      description: undefined,
      start: new Date("2030-03-05T09:00:00Z"),
      end: new Date("2030-03-05T10:00:00Z"),
      attendees: ["giulia@azienda.it"],
    });
  });

  it("errore del servizio → messaggio", async () => {
    m.propose.mockResolvedValue({ status: "invalid_input", message: "L'inizio è già passato." });
    expect(await proposeMeeting(input)).toEqual({ ok: false, error: "L'inizio è già passato." });
  });

  it("N8nError → messaggio in italiano", async () => {
    m.propose.mockRejectedValue(new N8nError("timeout", "x"));
    expect(await proposeMeeting(input)).toEqual({ ok: false, error: MSG_TIMEOUT });
  });
});
