"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin, type SessionUser } from "@/lib/auth/session";
import { createSupabaseRepo, type DbClient } from "@/lib/db/repo";
import { createServiceSupabase } from "@/lib/supabase/admin";
import { createServerSupabase } from "@/lib/supabase/server";

// Azioni di amministrazione. Ognuna verifica `requireAdmin()` per prima cosa e scrive con
// il client dell'utente (RLS + privilegi di colonna); solo l'audit e la revoca delle
// sessioni passano dal client service_role.

export type ActionResult = { ok: true } | { ok: false; error: string };

const MSG_INVALID = "Dati non validi.";
const MSG_FAILED = "Operazione non riuscita, riprova.";

const ok = (): ActionResult => ({ ok: true });
const fail = (error: string): ActionResult => ({ ok: false, error });

const emailSchema = z.string().trim().toLowerCase().pipe(z.email());
const roleSchema = z.enum(["user", "admin"]);
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const daySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  });

const addUserSchema = z.object({
  email: emailSchema,
  fullName: z.string().trim().min(1).max(120),
  role: roleSchema,
});

/** Stessa regola del check `allowed_users_calendar_id_check`: niente spazi, `/`, URL o valori enormi. */
const CALENDAR_ID_PATTERN = /^[A-Za-z0-9._@+-]{3,254}$/;

const addDemoColleagueSchema = z.object({
  fullName: z.string().trim().min(1).max(120),
  calendarId: z.string().trim().regex(CALENDAR_ID_PATTERN).toLowerCase(),
});

const DEMO_DOMAIN = "agenda.local";
const MAX_SLUG = 40;

/** Nome → slug ASCII minuscolo ("Niccolò D'Àlvarez" → "niccolo-d-alvarez"). */
function demoSlug(fullName: string): string {
  const slug = fullName
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, MAX_SLUG)
    .replace(/^-+|-+$/g, "");
  return slug || "collega";
}

const workHoursSchema = z
  .object({
    days: z.array(z.number().int().min(1).max(7)).min(1).max(7),
    ranges: z
      .array(z.object({ from: hhmm, to: hhmm }).refine((r) => r.from < r.to))
      .min(1)
      .max(4),
  })
  .transform((wh) => ({
    days: [...new Set(wh.days)].sort((a, b) => a - b),
    ranges: [...wh.ranges].sort((a, b) => a.from.localeCompare(b.from)),
  }))
  .refine((wh) => wh.ranges.every((r, i) => i === 0 || wh.ranges[i - 1].to <= r.from));

async function audit(
  admin: SessionUser,
  userDb: DbClient,
  action: string,
  targetType: string,
  targetId: string,
  details: Record<string, unknown> = {},
) {
  try {
    await createSupabaseRepo(userDb, createServiceSupabase()).audit({
      actorId: admin.id,
      actorEmail: admin.email,
      action,
      targetType,
      targetId,
      details,
    });
  } catch (err) {
    console.error(`[admin] audit ${action} non registrato`, err);
  }
}

function dbFailure(what: string, error: { message: string }): ActionResult {
  console.error(`[admin] ${what}: ${error.message}`);
  return fail(MSG_FAILED);
}

function done(): ActionResult {
  revalidatePath("/admin");
  return ok();
}

// ------------------------------------------------------------------------ utenti

export async function addAllowedUser(input: {
  email: string;
  fullName: string;
  role: "user" | "admin";
}): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = addUserSchema.safeParse(input);
  if (!parsed.success) return fail(MSG_INVALID);
  // Qualsiasi dominio (anche Gmail): l'accesso dipende solo dall'elenco.
  const { email, fullName, role } = parsed.data;

  const db = await createServerSupabase();
  const { error } = await db
    .from("allowed_users")
    .insert({ email, full_name: fullName, role, active: true });
  if (error) {
    if (error.code === "23505") return fail("Utente già presente.");
    return dbFailure("addAllowedUser", error);
  }
  await audit(admin, db, "user_added", "allowed_user", email, { role });
  return done();
}

/**
 * Collega demo: una persona della rubrica senza accesso (`can_login = false`) collegata a un
 * calendario Google secondario. Email interna `demo+<slug>@agenda.local`, unica (-2, -3, …).
 */
export async function addDemoColleague(input: {
  fullName: string;
  calendarId: string;
}): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = addDemoColleagueSchema.safeParse(input);
  if (!parsed.success) return fail(MSG_INVALID);
  const { fullName, calendarId } = parsed.data;

  const db = await createServerSupabase();
  const slug = demoSlug(fullName);
  // Lo slug contiene solo [a-z0-9-]: nessun carattere jolly di LIKE oltre al % voluto.
  const taken = await db
    .from("allowed_users")
    .select("email")
    .like("email", `demo+${slug}%@${DEMO_DOMAIN}`);
  if (taken.error) return dbFailure("addDemoColleague", taken.error);
  const used = new Set((taken.data ?? []).map((r) => r.email));
  let email = `demo+${slug}@${DEMO_DOMAIN}`;
  for (let n = 2; used.has(email); n++) email = `demo+${slug}-${n}@${DEMO_DOMAIN}`;

  const { error } = await db.from("allowed_users").insert({
    email,
    full_name: fullName,
    role: "user",
    active: true,
    can_login: false,
    calendar_id: calendarId,
  });
  if (error) {
    if (error.code === "23505") return fail("Collega già presente, riprova.");
    return dbFailure("addDemoColleague", error);
  }
  await audit(admin, db, "demo_colleague_added", "allowed_user", email, { calendarId });
  return done();
}

/**
 * Cancella le sessioni Supabase dell'utente (refresh token compresi). Vero se non ne
 * restano: anche quando l'utente non è mai entrato (nessun profilo).
 */
async function revokeSessions(email: string): Promise<boolean> {
  const service = createServiceSupabase();
  const profile = await service.from("profiles").select("id").eq("email", email).maybeSingle();
  if (profile.error) {
    console.error(`[admin] revoca sessioni: ${profile.error.message}`);
    return false;
  }
  if (!profile.data) return true;
  const { error } = await service.rpc("revoke_user_sessions", { p_user_id: profile.data.id });
  if (error) {
    console.error(`[admin] revoca sessioni: ${error.message}`);
    return false;
  }
  return true;
}

export async function setUserActive(email: string, active: boolean): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = z.object({ email: emailSchema, active: z.boolean() }).safeParse({ email, active });
  if (!parsed.success) return fail(MSG_INVALID);
  const target = parsed.data.email;
  if (!parsed.data.active && target === admin.email.toLowerCase()) {
    return fail("Non puoi disattivare il tuo account.");
  }

  const db = await createServerSupabase();
  const { data, error } = await db
    .from("allowed_users")
    .update({ active: parsed.data.active })
    .eq("email", target)
    .select("email")
    .maybeSingle();
  if (error) return dbFailure("setUserActive", error);
  if (!data) return fail("Utente non trovato.");

  if (parsed.data.active) {
    await audit(admin, db, "user_reactivated", "allowed_user", target);
    return done();
  }

  const sessionsRevoked = await revokeSessions(target);
  await audit(admin, db, "user_deactivated", "allowed_user", target, { sessionsRevoked });
  revalidatePath("/admin");
  return sessionsRevoked
    ? ok()
    : fail("Utente disattivato, ma la chiusura delle sue sessioni non è riuscita: riprova.");
}

export async function setUserRole(email: string, role: "user" | "admin"): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = z.object({ email: emailSchema, role: roleSchema }).safeParse({ email, role });
  if (!parsed.success) return fail(MSG_INVALID);
  const target = parsed.data.email;
  if (parsed.data.role !== "admin" && target === admin.email.toLowerCase()) {
    return fail("Non puoi togliere a te stesso il ruolo di amministratore.");
  }

  const db = await createServerSupabase();
  let update = db.from("allowed_users").update({ role: parsed.data.role }).eq("email", target);
  // Un collega demo (senza accesso) non diventa mai admin: filtro nello stesso UPDATE.
  if (parsed.data.role === "admin") update = update.eq("can_login", true);
  const { data, error } = await update.select("email").maybeSingle();
  if (error) return dbFailure("setUserRole", error);
  if (!data) {
    if (parsed.data.role === "admin") {
      const row = await db
        .from("allowed_users")
        .select("email, can_login")
        .eq("email", target)
        .maybeSingle();
      if (row.data && !row.data.can_login) {
        return fail("Un collega demo non può diventare amministratore.");
      }
    }
    return fail("Utente non trovato.");
  }
  await audit(admin, db, "user_role_changed", "allowed_user", target, { role: parsed.data.role });
  return done();
}

// ------------------------------------------------------------- orario e chiusure

export async function updateWorkHours(workHours: {
  days: number[];
  ranges: { from: string; to: string }[];
}): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = workHoursSchema.safeParse(workHours);
  if (!parsed.success) {
    return fail("Orario non valido: scegli almeno un giorno e fasce orarie non sovrapposte.");
  }

  const db = await createServerSupabase();
  const { data, error } = await db
    .from("app_settings")
    .update({ work_hours: parsed.data, updated_at: new Date().toISOString() })
    .eq("id", 1)
    .select("id")
    .maybeSingle();
  if (error) return dbFailure("updateWorkHours", error);
  if (!data) return fail(MSG_FAILED);
  await audit(admin, db, "work_hours_updated", "app_settings", "1", { workHours: parsed.data });
  return done();
}

export async function addClosure(day: string, label: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = z
    .object({ day: daySchema, label: z.string().trim().max(100) })
    .safeParse({ day, label });
  if (!parsed.success) return fail("Data o descrizione non valida.");

  const db = await createServerSupabase();
  const { error } = await db
    .from("closures")
    .insert({ day: parsed.data.day, label: parsed.data.label || null });
  if (error) {
    if (error.code === "23505") return fail("Chiusura già presente per questo giorno.");
    return dbFailure("addClosure", error);
  }
  await audit(admin, db, "closure_added", "closure", parsed.data.day, { label: parsed.data.label });
  return done();
}

export async function removeClosure(day: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  const parsed = daySchema.safeParse(day);
  if (!parsed.success) return fail("Data non valida.");

  const db = await createServerSupabase();
  const { data, error } = await db
    .from("closures")
    .delete()
    .eq("day", parsed.data)
    .select("day")
    .maybeSingle();
  if (error) return dbFailure("removeClosure", error);
  if (!data) return fail("Chiusura non trovata.");
  await audit(admin, db, "closure_removed", "closure", parsed.data);
  return done();
}
