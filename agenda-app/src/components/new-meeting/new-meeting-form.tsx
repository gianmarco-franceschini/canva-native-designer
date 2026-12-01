"use client";

import { TZDate } from "@date-fns/tz";
import { useId, useRef, useState } from "react";
import { proposeMeeting } from "@/app/(app)/nuova/actions";
import { formatTime } from "@/components/chat/format";
import { ProposalCard } from "@/components/proposal-card";
import { MAX_ATTENDEES } from "@/lib/agent/limits";
import type { Proposal } from "@/lib/agent/tools";
import { TIME_ZONE } from "@/lib/scheduling/types";
import { AttendeePicker, type Colleague } from "./attendee-picker";
import { BusyTimeline, type TimelineRow } from "./busy-timeline";

type Iso = { start: string; end: string };
type Availability = {
  dayStart: Date;
  dayEnd: Date;
  dayLabel: string;
  rows: TimelineRow[];
  busy: Record<string, Iso[]>;
  slots: Iso[];
};

const DURATIONS = [
  { minutes: 30, label: "30 minuti" },
  { minutes: 60, label: "1 ora" },
  { minutes: 90, label: "1 ora e 30" },
  { minutes: 120, label: "2 ore" },
];

const MSG_NETWORK = "Impossibile contattare il server, riprova.";
const MSG_SESSION = "Sessione scaduta: ricarica la pagina e accedi di nuovo.";
const MSG_GENERIC = "Operazione non riuscita, riprova.";

const dayLabelFmt = new Intl.DateTimeFormat("it-IT", {
  timeZone: TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
});

/** Inizio e fine (esclusa) del giorno `YYYY-MM-DD` a Roma. */
function romeDay(day: string): { start: Date; end: Date } {
  const [y, m, d] = day.split("-").map(Number);
  return { start: new TZDate(y, m - 1, d, TIME_ZONE), end: new TZDate(y, m - 1, d + 1, TIME_ZONE) };
}

const shortName = (name: string) => {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : name;
};

const fieldClass =
  "min-h-11 rounded-[10px] border border-[#CBD1DA] bg-white px-3.5 text-[15px] focus:border-[#1F4FC7] focus:outline-none";
const primaryButton =
  "min-h-11 rounded-[10px] bg-[#1F4FC7] px-5 text-[15px] font-semibold text-white hover:bg-[#163B96] disabled:cursor-not-allowed disabled:opacity-60";

export function NewMeetingForm({
  colleagues,
  userEmail,
  today,
}: {
  colleagues: Colleague[];
  userEmail: string;
  today: string;
}) {
  const ids = { title: useId(), day: useId(), duration: useId(), notes: useId() };
  const [title, setTitle] = useState("");
  const [attendees, setAttendees] = useState<Colleague[]>([]);
  const [day, setDay] = useState(today);
  const [duration, setDuration] = useState(60);
  const [notes, setNotes] = useState("");

  const [availability, setAvailability] = useState<Availability | null>(null);
  const [slot, setSlot] = useState(0);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  /** Un cambio di partecipanti, giorno o durata rende superati i risultati. */
  function invalidate() {
    setAvailability(null);
    setProposal(null);
    setError(null);
  }

  async function run(fn: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      await fn();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function search(e: React.FormEvent) {
    e.preventDefault();
    if (attendees.length === 0) {
      setError("Aggiungi almeno un collega.");
      return;
    }
    const { start, end } = romeDay(day);
    const people = attendees;
    return run(async () => {
      setProposal(null);
      let res: Response;
      try {
        res = await fetch("/api/availability", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            attendees: people.map((a) => a.email),
            durationMinutes: duration,
            from: start.toISOString(),
            to: end.toISOString(),
          }),
        });
      } catch {
        setError(MSG_NETWORK);
        return;
      }
      if (res.status === 401) {
        setError(MSG_SESSION);
        return;
      }
      const data = (await res.json().catch(() => null)) as {
        error?: unknown;
        busy?: Record<string, Iso[]>;
        unreadable?: string[];
        slots?: Iso[];
      } | null;
      if (!res.ok || !data?.busy || !data.slots) {
        setError(typeof data?.error === "string" ? data.error : MSG_GENERIC);
        return;
      }
      const unreadable = new Set(data.unreadable ?? []);
      const label = dayLabelFmt.format(start);
      setAvailability({
        dayStart: start,
        dayEnd: end,
        dayLabel: label.charAt(0).toUpperCase() + label.slice(1),
        busy: data.busy,
        slots: data.slots,
        rows: [
          { email: userEmail, label: "Tu", unreadable: unreadable.has(userEmail) },
          ...people.map((p) => ({
            email: p.email,
            label: shortName(p.name),
            unreadable: unreadable.has(p.email),
          })),
        ],
      });
      setSlot(0);
    });
  }

  function propose() {
    const chosen = availability?.slots[slot];
    if (!chosen) return;
    if (!title.trim()) {
      setError("Inserisci un titolo per la riunione.");
      return;
    }
    return run(async () => {
      try {
        const r = await proposeMeeting({
          title,
          description: notes.trim() || undefined,
          start: chosen.start,
          end: chosen.end,
          attendees: attendees.map((a) => a.email),
        });
        if (r.ok) setProposal(r.proposal);
        else setError(r.error);
      } catch {
        setError(MSG_GENERIC);
      }
    });
  }

  return (
    <div className="flex flex-wrap items-start gap-6">
      <form
        onSubmit={search}
        className="flex min-w-0 flex-[1_1_380px] flex-col gap-[18px] rounded-[14px] border border-[#E3E6EB] bg-white p-6"
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor={ids.title} className="text-sm font-semibold">
            Titolo
          </label>
          <input
            id={ids.title}
            type="text"
            required
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={fieldClass}
          />
        </div>

        <AttendeePicker
          colleagues={colleagues}
          selected={attendees}
          max={MAX_ATTENDEES}
          onChange={(next) => {
            setAttendees(next);
            invalidate();
          }}
        />

        <div className="grid grid-cols-2 gap-3.5">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={ids.day} className="text-sm font-semibold">
              Giorno
            </label>
            <input
              id={ids.day}
              type="date"
              required
              min={today}
              value={day}
              onChange={(e) => {
                setDay(e.target.value);
                invalidate();
              }}
              className={`${fieldClass} px-3`}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={ids.duration} className="text-sm font-semibold">
              Durata
            </label>
            <select
              id={ids.duration}
              value={duration}
              onChange={(e) => {
                setDuration(Number(e.target.value));
                invalidate();
              }}
              className={`${fieldClass} px-3`}
            >
              {DURATIONS.map((d) => (
                <option key={d.minutes} value={d.minutes}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={ids.notes} className="text-sm font-semibold">
            Note <span className="font-normal text-[#5B626D]">(facoltative)</span>
          </label>
          <textarea
            id={ids.notes}
            rows={3}
            maxLength={2000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="resize-y rounded-[10px] border border-[#CBD1DA] px-3.5 py-2.5 text-[15px] focus:border-[#1F4FC7] focus:outline-none"
          />
        </div>

        <button type="submit" disabled={busy} className={primaryButton}>
          Cerca orari liberi
        </button>
        {error && !availability && <ErrorBox message={error} />}
      </form>

      {availability && (
        <section
          aria-label="Disponibilità"
          className="flex min-w-0 flex-[1_1_420px] flex-col gap-[18px] rounded-[14px] border border-[#E3E6EB] bg-white p-6"
        >
          <div>
            <h2 className="m-0 text-lg font-semibold">{availability.dayLabel}</h2>
            <p className="m-0 mt-1 text-sm text-[#5B626D]">
              Solo libero/occupato: i dettagli degli impegni restano privati.
            </p>
          </div>

          <BusyTimeline
            rows={availability.rows}
            busy={availability.busy}
            dayStart={availability.dayStart}
            dayEnd={availability.dayEnd}
          />

          {proposal ? (
            <>
              <ProposalCard key={proposal.requestId} proposal={proposal} userEmail={userEmail} />
              <button
                type="button"
                onClick={() => setProposal(null)}
                className="self-start text-sm font-semibold text-[#1F4FC7] hover:text-[#163B96]"
              >
                Scegli un altro orario
              </button>
            </>
          ) : availability.slots.length === 0 ? (
            <p className="m-0 rounded-[10px] bg-[#F5F6F8] px-3.5 py-3 text-sm text-[#3D434D]">
              Nessun orario libero per tutti in questo giorno. Prova un altro giorno o una durata più breve.
            </p>
          ) : (
            <>
              <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
                <legend className="mb-2 text-sm font-semibold">Orari liberi per tutti</legend>
                {availability.slots.map((s, i) => (
                  <label
                    key={s.start}
                    className={
                      i === slot
                        ? "flex min-h-12 cursor-pointer items-center gap-2.5 rounded-[10px] border-2 border-[#1F4FC7] bg-[#EAF0FC] px-3.5 text-[15px] font-semibold"
                        : "flex min-h-12 cursor-pointer items-center gap-2.5 rounded-[10px] border border-[#CBD1DA] px-3.5 text-[15px]"
                    }
                  >
                    <input type="radio" name="slot" checked={i === slot} onChange={() => setSlot(i)} />
                    {formatTime(s.start)}–{formatTime(s.end)}
                  </label>
                ))}
              </fieldset>
              <button type="button" disabled={busy} onClick={propose} className={primaryButton}>
                Prepara la proposta
              </button>
              <p className="m-0 text-[13px] text-[#5B626D]">
                Nulla viene scritto sul calendario finché non confermi.
              </p>
            </>
          )}
          {error && <ErrorBox message={error} />}
        </section>
      )}
    </div>
  );
}

function ErrorBox({ message }: { message: string }) {
  return (
    <div role="alert" className="rounded-[10px] border border-[#EFC3C3] bg-[#FCEDED] px-3.5 py-3 text-sm text-[#7A1E1E]">
      {message}
    </div>
  );
}
