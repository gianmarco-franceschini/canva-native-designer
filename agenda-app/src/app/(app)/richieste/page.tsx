import type { Metadata } from "next";
import { RequestsList, type RequestItem } from "@/components/requests/requests-list";
import { requireUser } from "@/lib/auth/session";
import type { RequestStatus } from "@/lib/db/repo";
import { safeCalendarLink } from "@/lib/requests/calendar-link";
import { createServerSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Le mie richieste · Agenda aziendale" };

const LIMIT = 200;

function hadConflicts(snapshot: unknown): boolean {
  const s = snapshot as { conflicts?: unknown; unreadable?: unknown } | null;
  return (
    (Array.isArray(s?.conflicts) && s.conflicts.length > 0) ||
    (Array.isArray(s?.unreadable) && s.unreadable.length > 0)
  );
}

export default async function RequestsPage() {
  const user = await requireUser();
  const supabase = await createServerSupabase();
  // Client dell'utente: la RLS restituisce solo le sue richieste (il filtro è ridondante).
  const [requests, colleagues] = await Promise.all([
    supabase
      .from("event_requests")
      .select("id, title, start_at, end_at, attendee_emails, status, conflict_snapshot, google_event_link")
      .eq("user_id", user.id)
      .order("start_at", { ascending: false })
      .limit(LIMIT),
    supabase.rpc("list_colleagues"),
  ]);
  if (requests.error) throw new Error(`event_requests: ${requests.error.message}`);
  if (colleagues.error) throw new Error(`list_colleagues: ${colleagues.error.message}`);

  const names = new Map((colleagues.data ?? []).map((c) => [c.email.toLowerCase(), c.full_name]));
  const now = Date.now();
  const items: RequestItem[] = (requests.data ?? []).map((r) => ({
    id: r.id,
    title: r.title,
    start: r.start_at,
    end: r.end_at,
    status: r.status as RequestStatus,
    attendees: r.attendee_emails.map((e) => names.get(e.toLowerCase()) ?? e),
    hadConflicts: hadConflicts(r.conflict_snapshot),
    link: safeCalendarLink(r.google_event_link),
    past: new Date(r.start_at).getTime() < now,
  }));

  return (
    <main className="mx-auto box-border flex w-full max-w-[1080px] flex-col gap-5 px-4 py-8 sm:px-6">
      <RequestsList initial={items} />
    </main>
  );
}
