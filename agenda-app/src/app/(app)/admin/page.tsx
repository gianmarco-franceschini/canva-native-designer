import type { Metadata } from "next";
import { UsersPanel, type AdminUserRow } from "@/components/admin/users-panel";
import { WorkHoursPanel } from "@/components/admin/work-hours-panel";
import { ALERT_ACTIONS, AUDIT_ACTION_LABELS, parseAuditFilter } from "@/lib/admin/audit-actions";
import { requireAdmin } from "@/lib/auth/session";
import { DEFAULT_WORK_HOURS, TIME_ZONE, type WorkHours } from "@/lib/scheduling/types";
import { createServerSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Amministrazione · Agenda aziendale" };

const AUDIT_LIMIT = 200;

const whenFmt = new Intl.DateTimeFormat("it-IT", {
  timeZone: TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const dayKeyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE });

function detailsText(targetId: string | null, details: unknown): string {
  const parts: string[] = [];
  if (targetId) parts.push(targetId);
  if (details && typeof details === "object" && !Array.isArray(details)) {
    for (const [k, v] of Object.entries(details)) {
      parts.push(`${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`);
    }
  }
  return parts.join(" · ");
}

function asWorkHours(value: unknown): WorkHours {
  const wh = value as Partial<WorkHours> | null;
  return Array.isArray(wh?.days) && Array.isArray(wh?.ranges)
    ? { days: wh.days, ranges: wh.ranges }
    : DEFAULT_WORK_HOURS;
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requireAdmin();
  const action = parseAuditFilter((await searchParams).azione);
  // Client dell'utente: RLS (is_admin) e privilegi di colonna valgono anche qui.
  const supabase = await createServerSupabase();

  let auditQuery = supabase
    .from("audit_log")
    .select("id, created_at, actor_email, action, target_id, details")
    .order("created_at", { ascending: false })
    .limit(AUDIT_LIMIT);
  if (action) auditQuery = auditQuery.eq("action", action);

  const [users, settings, closures, audit] = await Promise.all([
    supabase
      .from("allowed_users")
      .select("email, full_name, role, active, can_login, calendar_id")
      .order("full_name"),
    supabase.from("app_settings").select("work_hours").eq("id", 1).maybeSingle(),
    supabase.from("closures").select("day, label").gte("day", dayKeyFmt.format(new Date())).order("day"),
    auditQuery,
  ]);
  for (const [name, r] of [["allowed_users", users], ["app_settings", settings], ["closures", closures], ["audit_log", audit]] as const) {
    if (r.error) throw new Error(`${name}: ${r.error.message}`);
  }

  const userRows: AdminUserRow[] = (users.data ?? []).map((u) => ({
    email: u.email,
    fullName: u.full_name,
    role: u.role === "admin" ? "admin" : "user",
    active: u.active,
    canLogin: u.can_login,
    calendarId: u.calendar_id,
  }));

  return (
    <main className="mx-auto box-border flex w-full max-w-[1160px] flex-col gap-6 px-4 py-8 sm:px-6">
      <h1 className="m-0 text-[28px] font-bold">Amministrazione</h1>

      <div className="flex flex-wrap items-start gap-6">
        <UsersPanel users={userRows} selfEmail={admin.email} />
        <WorkHoursPanel workHours={asWorkHours(settings.data?.work_hours)} closures={closures.data ?? []} />
      </div>

      <section
        aria-label="Registro attività"
        className="flex flex-col gap-4 rounded-[14px] border border-[#E3E6EB] bg-white p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="m-0 text-lg font-semibold">
            Registro attività <span className="font-normal text-[#5B626D]">· ultimi {AUDIT_LIMIT}</span>
          </h2>
          <form method="get" className="flex items-center gap-2 text-sm">
            <label htmlFor="azione">Tipo</label>
            <select
              id="azione"
              name="azione"
              defaultValue={action ?? ""}
              className="min-h-10 rounded-lg border border-[#CBD1DA] bg-white px-2.5 text-sm"
            >
              <option value="">Tutti</option>
              {Object.entries(AUDIT_ACTION_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <button type="submit" className="min-h-10 rounded-lg border border-[#CBD1DA] bg-white px-3 text-sm font-semibold hover:bg-[#F5F6F8]">
              Filtra
            </button>
          </form>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E3E6EB] text-left text-[#5B626D]">
                <th className="px-2 py-2.5 font-semibold">Quando</th>
                <th className="px-2 py-2.5 font-semibold">Chi</th>
                <th className="px-2 py-2.5 font-semibold">Azione</th>
                <th className="px-2 py-2.5 font-semibold">Dettagli</th>
              </tr>
            </thead>
            <tbody>
              {(audit.data ?? []).length === 0 && (
                <tr>
                  <td colSpan={4} className="px-2 py-4 text-[#5B626D]">
                    Nessuna attività registrata.
                  </td>
                </tr>
              )}
              {(audit.data ?? []).map((row) => {
                const alert = ALERT_ACTIONS.has(row.action);
                return (
                  <tr key={row.id} className="border-b border-[#EEF0F3] align-top">
                    <td className="whitespace-nowrap px-2 py-3 text-[#3D434D]">{whenFmt.format(new Date(row.created_at))}</td>
                    <td className={`px-2 py-3 ${alert ? "text-[#9B2C2C]" : ""}`}>{row.actor_email ?? "—"}</td>
                    <td className={`px-2 py-3 ${alert ? "font-semibold text-[#9B2C2C]" : ""}`}>
                      {AUDIT_ACTION_LABELS[row.action] ?? row.action}
                    </td>
                    <td className="break-all px-2 py-3 text-[#3D434D]">{detailsText(row.target_id, row.details)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
