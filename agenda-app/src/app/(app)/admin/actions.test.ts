import { beforeEach, describe, expect, it, vi } from "vitest";

type Result = { data: unknown; error: { code?: string; message: string } | null };
type Call = {
  table: string;
  op: "select" | "insert" | "update" | "delete";
  payload?: unknown;
  filters: [string, unknown][];
};

/** Client Supabase finto: registra le chiamate e risponde con `respond`. */
function fakeDb(respond: (c: Call) => Result = () => ({ data: null, error: null })) {
  const calls: Call[] = [];
  const rpcs: { fn: string; args: unknown }[] = [];
  let rpcResult: Result = { data: null, error: null };
  const db = {
    from(table: string) {
      const call: Call = { table, op: "select", filters: [] };
      calls.push(call);
      const run = () => Promise.resolve(respond(call));
      const b = {
        select: () => b,
        insert: (p: unknown) => ((call.op = "insert"), (call.payload = p), b),
        update: (p: unknown) => ((call.op = "update"), (call.payload = p), b),
        delete: () => ((call.op = "delete"), b),
        eq: (k: string, v: unknown) => (call.filters.push([k, v]), b),
        maybeSingle: run,
        single: run,
        then: (ok: (r: Result) => unknown, ko: (e: unknown) => unknown) => run().then(ok, ko),
      };
      return b;
    },
    rpc(fn: string, args: unknown) {
      rpcs.push({ fn, args });
      return Promise.resolve(rpcResult);
    },
  };
  return {
    db,
    calls,
    rpcs,
    setRpcResult: (r: Result) => {
      rpcResult = r;
    },
  };
}

const ADMIN = { id: "a1", email: "capo@azienda.it", fullName: "Capo", role: "admin" as const };

const m = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  user: null as unknown as ReturnType<typeof fakeDb>,
  service: null as unknown as ReturnType<typeof fakeDb>,
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth/session", () => ({ requireAdmin: m.requireAdmin }));
vi.mock("@/lib/supabase/server", () => ({ createServerSupabase: async () => m.user.db }));
vi.mock("@/lib/supabase/admin", () => ({ createServiceSupabase: () => m.service.db }));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));

const actions = await import("./actions");

const audits = () =>
  m.service.calls.filter((c) => c.table === "audit_log" && c.op === "insert").map((c) => c.payload);

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  m.requireAdmin.mockReset().mockResolvedValue(ADMIN);
  m.revalidatePath.mockReset();
  m.user = fakeDb((c) => ({
    data: c.op === "insert" ? null : { ok: true },
    error: null,
  }));
  m.service = fakeDb((c) =>
    c.table === "profiles" ? { data: { id: "u-giulia" }, error: null } : { data: null, error: null },
  );
});

describe("autorizzazione", () => {
  const calls: [string, () => Promise<unknown>][] = [
    ["addAllowedUser", () => actions.addAllowedUser({ email: "g@azienda.it", fullName: "G", role: "user" })],
    ["setUserActive", () => actions.setUserActive("g@azienda.it", false)],
    ["setUserRole", () => actions.setUserRole("g@azienda.it", "admin")],
    ["updateWorkHours", () => actions.updateWorkHours({ days: [1], ranges: [{ from: "09:00", to: "13:00" }] })],
    ["addClosure", () => actions.addClosure("2030-12-24", "Vigilia")],
    ["removeClosure", () => actions.removeClosure("2030-12-24")],
  ];

  it.each(calls)("%s da non admin → rifiutata senza scritture", async (_name, call) => {
    m.requireAdmin.mockRejectedValue(new Error("NEXT_NOT_FOUND"));
    await expect(call()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(m.user.calls).toEqual([]);
    expect(m.service.calls).toEqual([]);
    expect(m.service.rpcs).toEqual([]);
  });
});

describe("addAllowedUser", () => {
  it.each(["x@gmail.com", "Mario.Rossi@GMAIL.com", "x@sub.azienda.it", "x@altro-dominio.org"])(
    "accetta un'email di qualsiasi dominio: %s",
    async (email) => {
      const r = await actions.addAllowedUser({ email, fullName: "X", role: "user" });
      expect(r).toEqual({ ok: true });
      expect(m.user.calls).toEqual([
        expect.objectContaining({
          table: "allowed_users",
          op: "insert",
          payload: { email: email.toLowerCase(), full_name: "X", role: "user", active: true },
        }),
      ]);
    },
  );

  it.each(["non-una-email", "x@y@gmail.com", "x @gmail.com", ""])("rifiuta %j", async (email) => {
    const r = await actions.addAllowedUser({ email, fullName: "X", role: "user" });
    expect(r).toEqual({ ok: false, error: "Dati non validi." });
    expect(m.user.calls).toEqual([]);
  });

  it("rifiuta ruolo non valido", async () => {
    const r = await actions.addAllowedUser({
      email: "g@azienda.it",
      fullName: "G",
      role: "root" as "user",
    });
    expect(r.ok).toBe(false);
    expect(m.user.calls).toEqual([]);
  });

  it("inserisce con il client utente (RLS), email minuscola, e scrive l'audit", async () => {
    const r = await actions.addAllowedUser({
      email: " Giulia@Azienda.IT ",
      fullName: " Giulia Bianchi ",
      role: "user",
    });
    expect(r).toEqual({ ok: true });
    expect(m.user.calls).toEqual([
      {
        table: "allowed_users",
        op: "insert",
        payload: { email: "giulia@azienda.it", full_name: "Giulia Bianchi", role: "user", active: true },
        filters: [],
      },
    ]);
    expect(audits()).toEqual([
      expect.objectContaining({
        action: "user_added",
        actor_id: "a1",
        actor_email: "capo@azienda.it",
        target_type: "allowed_user",
        target_id: "giulia@azienda.it",
      }),
    ]);
    expect(m.revalidatePath).toHaveBeenCalledWith("/admin");
  });

  it("utente già presente → messaggio dedicato", async () => {
    m.user = fakeDb(() => ({ data: null, error: { code: "23505", message: "duplicate" } }));
    const r = await actions.addAllowedUser({ email: "g@azienda.it", fullName: "G", role: "user" });
    expect(r).toEqual({ ok: false, error: "Utente già presente." });
    expect(audits()).toEqual([]);
  });
});

describe("setUserActive", () => {
  it("l'admin non può disattivare sé stesso", async () => {
    const r = await actions.setUserActive("Capo@azienda.it", false);
    expect(r).toEqual({ ok: false, error: "Non puoi disattivare il tuo account." });
    expect(m.user.calls).toEqual([]);
    expect(m.service.rpcs).toEqual([]);
  });

  it("disattiva e revoca le sessioni dell'utente", async () => {
    const r = await actions.setUserActive("giulia@azienda.it", false);
    expect(r).toEqual({ ok: true });
    expect(m.user.calls[0]).toEqual({
      table: "allowed_users",
      op: "update",
      payload: { active: false },
      filters: [["email", "giulia@azienda.it"]],
    });
    expect(m.service.calls[0]).toMatchObject({
      table: "profiles",
      op: "select",
      filters: [["email", "giulia@azienda.it"]],
    });
    expect(m.service.rpcs).toEqual([{ fn: "revoke_user_sessions", args: { p_user_id: "u-giulia" } }]);
    expect(audits()).toEqual([
      expect.objectContaining({
        action: "user_deactivated",
        target_id: "giulia@azienda.it",
        details: { sessionsRevoked: true },
      }),
    ]);
  });

  it("revoca non riuscita → errore (la disattivazione resta) e audit", async () => {
    m.service.setRpcResult({ data: null, error: { message: "boom" } });
    const r = await actions.setUserActive("giulia@azienda.it", false);
    expect(r.ok).toBe(false);
    expect(audits()).toEqual([
      expect.objectContaining({ action: "user_deactivated", details: { sessionsRevoked: false } }),
    ]);
  });

  it("utente mai entrato: nessuna sessione da revocare", async () => {
    m.service = fakeDb(() => ({ data: null, error: null }));
    const r = await actions.setUserActive("giulia@azienda.it", false);
    expect(r).toEqual({ ok: true });
    expect(m.service.rpcs).toEqual([]);
  });

  it("riattivazione: nessuna revoca", async () => {
    const r = await actions.setUserActive("giulia@azienda.it", true);
    expect(r).toEqual({ ok: true });
    expect(m.service.rpcs).toEqual([]);
    expect(audits()).toEqual([expect.objectContaining({ action: "user_reactivated" })]);
  });

  it("riga non aggiornata (inesistente o RLS) → errore, nessuna revoca", async () => {
    m.user = fakeDb(() => ({ data: null, error: null }));
    const r = await actions.setUserActive("giulia@azienda.it", false);
    expect(r).toEqual({ ok: false, error: "Utente non trovato." });
    expect(m.service.rpcs).toEqual([]);
    expect(audits()).toEqual([]);
  });
});

describe("setUserRole", () => {
  it("l'admin non può declassare sé stesso", async () => {
    const r = await actions.setUserRole("capo@azienda.it", "user");
    expect(r).toEqual({ ok: false, error: "Non puoi togliere a te stesso il ruolo di amministratore." });
    expect(m.user.calls).toEqual([]);
  });

  it("cambia ruolo e scrive l'audit", async () => {
    const r = await actions.setUserRole("giulia@azienda.it", "admin");
    expect(r).toEqual({ ok: true });
    expect(m.user.calls[0]).toMatchObject({ op: "update", payload: { role: "admin" } });
    expect(audits()).toEqual([
      expect.objectContaining({ action: "user_role_changed", details: { role: "admin" } }),
    ]);
  });
});

describe("updateWorkHours", () => {
  it.each([
    ["nessun giorno", { days: [], ranges: [{ from: "09:00", to: "13:00" }] }],
    ["giorno fuori scala", { days: [0], ranges: [{ from: "09:00", to: "13:00" }] }],
    ["fine prima dell'inizio", { days: [1], ranges: [{ from: "13:00", to: "09:00" }] }],
    ["formato orario", { days: [1], ranges: [{ from: "9", to: "13:00" }] }],
    [
      "fasce sovrapposte",
      { days: [1], ranges: [{ from: "09:00", to: "13:00" }, { from: "12:00", to: "18:00" }] },
    ],
  ])("rifiuta %s", async (_n, wh) => {
    const r = await actions.updateWorkHours(wh);
    expect(r.ok).toBe(false);
    expect(m.user.calls).toEqual([]);
  });

  it("salva giorni ordinati e senza duplicati", async () => {
    const r = await actions.updateWorkHours({
      days: [5, 1, 1, 3],
      ranges: [
        { from: "14:00", to: "18:00" },
        { from: "09:00", to: "13:00" },
      ],
    });
    expect(r).toEqual({ ok: true });
    expect(m.user.calls[0]).toMatchObject({
      table: "app_settings",
      op: "update",
      payload: {
        work_hours: {
          days: [1, 3, 5],
          ranges: [
            { from: "09:00", to: "13:00" },
            { from: "14:00", to: "18:00" },
          ],
        },
      },
      filters: [["id", 1]],
    });
    expect(audits()).toEqual([expect.objectContaining({ action: "work_hours_updated" })]);
  });
});

describe("chiusure", () => {
  it.each(["2030-02-30", "24/12/2030", ""])("addClosure rifiuta la data %s", async (day) => {
    const r = await actions.addClosure(day, "x");
    expect(r.ok).toBe(false);
    expect(m.user.calls).toEqual([]);
  });

  it("addClosure inserisce e scrive l'audit", async () => {
    const r = await actions.addClosure("2030-12-24", " Vigilia ");
    expect(r).toEqual({ ok: true });
    expect(m.user.calls[0]).toMatchObject({
      table: "closures",
      op: "insert",
      payload: { day: "2030-12-24", label: "Vigilia" },
    });
    expect(audits()).toEqual([
      expect.objectContaining({ action: "closure_added", target_id: "2030-12-24" }),
    ]);
  });

  it("removeClosure: chiusura inesistente → errore", async () => {
    m.user = fakeDb(() => ({ data: null, error: null }));
    const r = await actions.removeClosure("2030-12-24");
    expect(r).toEqual({ ok: false, error: "Chiusura non trovata." });
    expect(audits()).toEqual([]);
  });

  it("removeClosure elimina e scrive l'audit", async () => {
    const r = await actions.removeClosure("2030-12-24");
    expect(r).toEqual({ ok: true });
    expect(m.user.calls[0]).toMatchObject({
      table: "closures",
      op: "delete",
      filters: [["day", "2030-12-24"]],
    });
    expect(audits()).toEqual([expect.objectContaining({ action: "closure_removed" })]);
  });
});
