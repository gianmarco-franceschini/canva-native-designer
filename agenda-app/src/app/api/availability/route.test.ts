import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { N8nError } from "@/lib/n8n/client";
import { MSG_CALENDAR_ERROR, MSG_TIMEOUT } from "@/lib/requests/service";

const m = vi.hoisted(() => ({
  user: null as unknown,
  deps: { marker: "deps" },
  suggest: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({ getApiUser: async () => m.user }));
vi.mock("@/lib/requests/deps", () => ({ createRequestDeps: async () => m.deps }));
vi.mock("@/lib/requests/service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/requests/service")>()),
  suggestSlots: m.suggest,
}));

const { POST } = await import("./route");

const user = { id: "u1", email: "anna@azienda.it", fullName: "Anna Rossi", role: "user" };
const valid = {
  attendees: ["giulia@azienda.it", "marco@azienda.it"],
  durationMinutes: 60,
  from: "2030-03-05T00:00:00+01:00",
  to: "2030-03-06T00:00:00+01:00",
};

function req({ origin = "https://agenda.example.com", body = valid as unknown } = {}) {
  const headers: Record<string, string> = {
    host: "agenda.example.com",
    "content-type": "application/json",
  };
  if (origin) headers.origin = origin;
  return new NextRequest("https://agenda.example.com/api/availability", {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const iv = (s: string, e: string) => ({ start: new Date(s), end: new Date(e) });

beforeEach(() => {
  m.user = user;
  m.suggest.mockReset();
});

describe("POST /api/availability", () => {
  it("senza sessione → 401", async () => {
    m.user = null;
    const res = await POST(req());
    expect(res.status).toBe(401);
    expect(m.suggest).not.toHaveBeenCalled();
  });

  it.each([
    ["estraneo", "https://evil.example.net"],
    ["assente", ""],
  ])("Origin %s → 403", async (_n, origin) => {
    const res = await POST(req({ origin }));
    expect(res.status).toBe(403);
    expect(m.suggest).not.toHaveBeenCalled();
  });

  const fifteen = Array.from({ length: 15 }, (_, i) => `p${i}@azienda.it`);
  it.each([
    ["non JSON", "{"],
    ["nessun partecipante", { ...valid, attendees: [] }],
    ["più di 14 partecipanti", { ...valid, attendees: fifteen }],
    ["partecipante non email", { ...valid, attendees: ["Giulia"] }],
    ["durata troppo breve", { ...valid, durationMinutes: 5 }],
    ["durata non intera", { ...valid, durationMinutes: 30.5 }],
    ["data senza scostamento", { ...valid, from: "2030-03-05T00:00:00" }],
    ["fine prima dell'inizio", { ...valid, to: "2030-03-04T00:00:00+01:00" }],
    ["intervallo oltre 14 giorni", { ...valid, to: "2030-03-20T00:00:00+01:00" }],
    ["campo in più", { ...valid, extra: 1 }],
  ])("corpo %s → 400", async (_n, body) => {
    const res = await POST(req({ body }));
    expect(res.status).toBe(400);
    expect(typeof (await res.json()).error).toBe("string");
    expect(m.suggest).not.toHaveBeenCalled();
  });

  it("restituisce occupati senza dettagli e al massimo 3 orari", async () => {
    m.suggest.mockResolvedValue({
      slots: [
        iv("2030-03-05T08:00:00Z", "2030-03-05T09:00:00Z"),
        iv("2030-03-05T09:00:00Z", "2030-03-05T10:00:00Z"),
        iv("2030-03-05T13:00:00Z", "2030-03-05T14:00:00Z"),
        iv("2030-03-05T15:00:00Z", "2030-03-05T16:00:00Z"),
      ],
      busy: {
        "anna@azienda.it": [iv("2030-03-05T10:00:00Z", "2030-03-05T11:00:00Z")],
        "giulia@azienda.it": [],
        "marco@azienda.it": [iv("2030-03-04T23:00:00Z", "2030-03-05T23:00:00Z")],
      },
      unreadable: ["marco@azienda.it"],
      unknown: [],
      ambiguous: [],
    });
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      busy: {
        "anna@azienda.it": [{ start: "2030-03-05T10:00:00.000Z", end: "2030-03-05T11:00:00.000Z" }],
        "giulia@azienda.it": [],
        "marco@azienda.it": [{ start: "2030-03-04T23:00:00.000Z", end: "2030-03-05T23:00:00.000Z" }],
      },
      unreadable: ["marco@azienda.it"],
      slots: [
        { start: "2030-03-05T08:00:00.000Z", end: "2030-03-05T09:00:00.000Z" },
        { start: "2030-03-05T09:00:00.000Z", end: "2030-03-05T10:00:00.000Z" },
        { start: "2030-03-05T13:00:00.000Z", end: "2030-03-05T14:00:00.000Z" },
      ],
    });
    expect(m.suggest).toHaveBeenCalledWith(m.deps, user, {
      attendees: valid.attendees,
      durationMinutes: 60,
      from: new Date("2030-03-04T23:00:00Z"),
      to: new Date("2030-03-05T23:00:00Z"),
    });
  });

  it("partecipanti fuori rubrica → 422", async () => {
    m.suggest.mockResolvedValue({
      slots: [],
      busy: {},
      unreadable: [],
      unknown: ["marco@azienda.it"],
      ambiguous: [],
    });
    const res = await POST(req());
    expect(res.status).toBe(422);
    expect((await res.json()).error).toMatch(/rubrica/);
  });

  it.each([
    ["timeout", MSG_TIMEOUT],
    ["http", MSG_CALENDAR_ERROR],
    ["invalid_response", MSG_CALENDAR_ERROR],
  ] as const)("N8nError %s → 502 con messaggio in italiano", async (kind, message) => {
    m.suggest.mockRejectedValue(new N8nError(kind, "dettaglio interno"));
    const res = await POST(req());
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: message });
  });

  it("altri errori non vengono mascherati", async () => {
    m.suggest.mockRejectedValue(new Error("db giù"));
    await expect(POST(req())).rejects.toThrow("db giù");
  });
});
