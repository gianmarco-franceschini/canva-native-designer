"use server";

import { z } from "zod";
import { MAX_ATTENDEES } from "@/lib/agent/limits";
import { toProposal, type Proposal } from "@/lib/agent/tools";
import { requireUser } from "@/lib/auth/session";
import { N8nError } from "@/lib/n8n/client";
import { createRequestDeps } from "@/lib/requests/deps";
import { MSG_CALENDAR_ERROR, MSG_TIMEOUT, proposeEvent } from "@/lib/requests/service";

export type ProposeMeetingResult = { ok: true; proposal: Proposal } | { ok: false; error: string };

const inputSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().max(2000).optional(),
  start: z.iso.datetime({ offset: true }),
  end: z.iso.datetime({ offset: true }),
  attendees: z.array(z.string().trim().toLowerCase().pipe(z.email())).min(1).max(MAX_ATTENDEES),
});

/**
 * Registra una proposta (stato `pending`) per l'orario scelto in "Nuova riunione". Non crea
 * nulla su Google: la conferma passa dalla scheda (POST /api/requests/:id/confirm).
 */
export async function proposeMeeting(input: z.input<typeof inputSchema>): Promise<ProposeMeetingResult> {
  const user = await requireUser();
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Dati della riunione non validi." };

  const deps = await createRequestDeps();
  try {
    const r = await proposeEvent(deps, user, {
      title: parsed.data.title,
      description: parsed.data.description,
      start: new Date(parsed.data.start),
      end: new Date(parsed.data.end),
      attendees: parsed.data.attendees,
    });
    if (r.status === "invalid_input") return { ok: false, error: r.message };
    if (r.status === "invalid_attendees") {
      return {
        ok: false,
        error: "Alcuni partecipanti non sono più nella rubrica aziendale: ricarica la pagina.",
      };
    }
    return { ok: true, proposal: await toProposal(deps, r) };
  } catch (err) {
    if (err instanceof N8nError) {
      return { ok: false, error: err.kind === "timeout" ? MSG_TIMEOUT : MSG_CALENDAR_ERROR };
    }
    throw err;
  }
}
