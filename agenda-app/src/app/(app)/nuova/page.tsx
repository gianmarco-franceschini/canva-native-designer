import type { Metadata } from "next";
import { NewMeetingForm } from "@/components/new-meeting/new-meeting-form";
import { requireUser } from "@/lib/auth/session";
import { TIME_ZONE } from "@/lib/scheduling/types";
import { createServerSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Nuova riunione · Agenda aziendale" };

const dayKeyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE });

export default async function NewMeetingPage() {
  const user = await requireUser();
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("list_colleagues");
  if (error) throw new Error(`list_colleagues: ${error.message}`);
  const colleagues = (data ?? [])
    .filter((c) => c.email.toLowerCase() !== user.email)
    .map((c) => ({ email: c.email.toLowerCase(), name: c.full_name }));

  return (
    <main className="mx-auto box-border flex w-full max-w-[1080px] flex-col gap-6 px-4 py-8 sm:px-6">
      <h1 className="m-0 text-[28px] font-bold">Nuova riunione</h1>
      <NewMeetingForm
        colleagues={colleagues}
        userEmail={user.email}
        today={dayKeyFmt.format(new Date())}
      />
    </main>
  );
}
