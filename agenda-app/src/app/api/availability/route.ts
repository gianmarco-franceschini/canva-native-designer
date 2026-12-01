import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { MAX_ATTENDEES } from "@/lib/agent/limits";
import { getApiUser } from "@/lib/auth/session";
import { forbidden, isSameOrigin, jsonError, unauthorized } from "@/lib/http/api";
import { N8nError } from "@/lib/n8n/client";
import { createRequestDeps } from "@/lib/requests/deps";
import { MSG_CALENDAR_ERROR, MSG_TIMEOUT, suggestSlots } from "@/lib/requests/service";
import type { Interval } from "@/lib/scheduling/types";

const MAX_BODY_CHARS = 8_000;
const MAX_RANGE_MS = 14 * 24 * 60 * 60 * 1000;
const MAX_SLOTS = 3;

const bodySchema = z
  .object({
    attendees: z.array(z.string().trim().toLowerCase().pipe(z.email())).min(1).max(MAX_ATTENDEES),
    durationMinutes: z.number().int().min(15).max(480),
    from: z.iso.datetime({ offset: true }),
    to: z.iso.datetime({ offset: true }),
  })
  .strict();

const toJson = (i: Interval) => ({ start: i.start.toISOString(), end: i.end.toISOString() });

/**
 * Disponibilità per il modulo "Nuova riunione": intervalli occupati (solo inizio/fine, mai
 * titoli) di richiedente e partecipanti, più i primi orari liberi per tutti.
 */
export async function POST(request: NextRequest) {
  const user = await getApiUser();
  if (!user) return unauthorized();
  if (!isSameOrigin(request)) return forbidden();

  const text = await request.text();
  if (text.length > MAX_BODY_CHARS) return jsonError(413, "Richiesta troppo grande.");
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return jsonError(400, "Richiesta non valida.");
  }
  const body = bodySchema.safeParse(json);
  if (!body.success) return jsonError(400, "Richiesta non valida.");

  const from = new Date(body.data.from);
  const to = new Date(body.data.to);
  if (to.getTime() <= from.getTime()) {
    return jsonError(400, "La fine dell'intervallo deve essere dopo l'inizio.");
  }
  if (to.getTime() - from.getTime() > MAX_RANGE_MS) {
    return jsonError(400, "L'intervallo massimo è di 14 giorni.");
  }

  let r: Awaited<ReturnType<typeof suggestSlots>>;
  try {
    r = await suggestSlots(await createRequestDeps(), user, {
      attendees: body.data.attendees,
      durationMinutes: body.data.durationMinutes,
      from,
      to,
    });
  } catch (err) {
    if (err instanceof N8nError) {
      return jsonError(502, err.kind === "timeout" ? MSG_TIMEOUT : MSG_CALENDAR_ERROR);
    }
    throw err;
  }
  if (r.unknown.length > 0 || r.ambiguous.length > 0) {
    return jsonError(422, "Alcuni partecipanti non sono più nella rubrica aziendale: ricarica la pagina.");
  }

  return NextResponse.json({
    busy: Object.fromEntries(Object.entries(r.busy).map(([email, list]) => [email, list.map(toJson)])),
    unreadable: r.unreadable,
    slots: r.slots.slice(0, MAX_SLOTS).map(toJson),
  });
}
