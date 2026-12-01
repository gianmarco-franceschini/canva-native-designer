"use client";

import { useState } from "react";
import { addClosure, removeClosure, updateWorkHours } from "@/app/(app)/admin/actions";
import type { WorkHours } from "@/lib/scheduling/types";
import { ActionError, useAdminAction } from "./use-admin-action";

export type ClosureRow = { day: string; label: string | null };

const DAYS = [
  { n: 1, short: "Lun" },
  { n: 2, short: "Mar" },
  { n: 3, short: "Mer" },
  { n: 4, short: "Gio" },
  { n: 5, short: "Ven" },
  { n: 6, short: "Sab" },
  { n: 7, short: "Dom" },
];
const MAX_RANGES = 4;

const fieldClass =
  "min-h-11 rounded-[10px] border border-[#CBD1DA] bg-white px-3 text-[15px] focus:border-[#1F4FC7] focus:outline-none";
const secondary =
  "min-h-11 rounded-[10px] border border-[#CBD1DA] bg-white px-4 text-sm font-semibold text-[#14161A] hover:bg-[#F5F6F8] disabled:opacity-60";

/** "Lun–Ven" per giorni consecutivi, altrimenti l'elenco. */
function daysLabel(days: number[]): string {
  const sorted = [...days].sort((a, b) => a - b);
  const name = (n: number) => DAYS.find((d) => d.n === n)?.short ?? String(n);
  const consecutive = sorted.every((d, i) => i === 0 || d === sorted[i - 1] + 1);
  if (sorted.length > 2 && consecutive) return `${name(sorted[0])}–${name(sorted[sorted.length - 1])}`;
  return sorted.map(name).join(", ");
}

const dayFmt = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const formatClosure = (day: string) => dayFmt.format(new Date(`${day}T00:00:00Z`));

function WorkHoursForm({ initial, onDone }: { initial: WorkHours; onDone: () => void }) {
  const [days, setDays] = useState<number[]>(initial.days);
  const [ranges, setRanges] = useState(initial.ranges.map((r) => ({ ...r })));
  const { pending, error, run } = useAdminAction();

  const setRange = (i: number, key: "from" | "to", value: string) =>
    setRanges((list) => list.map((r, j) => (j === i ? { ...r, [key]: value } : r)));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run(() => updateWorkHours({ days, ranges }), onDone);
      }}
      className="flex flex-col gap-3"
    >
      <fieldset className="m-0 flex flex-wrap gap-1.5 border-0 p-0">
        <legend className="mb-1.5 text-sm font-semibold">Giorni lavorativi</legend>
        {DAYS.map((d) => (
          <label key={d.n} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#CBD1DA] px-2.5 text-sm">
            <input
              type="checkbox"
              checked={days.includes(d.n)}
              onChange={(e) => setDays((list) => (e.target.checked ? [...list, d.n] : list.filter((x) => x !== d.n)))}
            />
            {d.short}
          </label>
        ))}
      </fieldset>
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-1.5 text-sm font-semibold">Fasce orarie</legend>
        {ranges.map((r, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2 text-sm">
            <input type="time" aria-label={`Inizio fascia ${i + 1}`} required value={r.from} onChange={(e) => setRange(i, "from", e.target.value)} className={fieldClass} />
            –
            <input type="time" aria-label={`Fine fascia ${i + 1}`} required value={r.to} onChange={(e) => setRange(i, "to", e.target.value)} className={fieldClass} />
            {ranges.length > 1 && (
              <button
                type="button"
                aria-label={`Rimuovi fascia ${i + 1}`}
                onClick={() => setRanges((list) => list.filter((_, j) => j !== i))}
                className="h-10 w-10 rounded-full text-[#5B626D] hover:bg-[#EEF1F5]"
              >
                ×
              </button>
            )}
          </div>
        ))}
        {ranges.length < MAX_RANGES && (
          <button
            type="button"
            onClick={() => setRanges((list) => [...list, { from: "", to: "" }])}
            className="self-start text-sm font-semibold text-[#1F4FC7] hover:text-[#163B96]"
          >
            Aggiungi fascia
          </button>
        )}
      </fieldset>
      <ActionError message={error} />
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending}
          className="min-h-11 rounded-[10px] bg-[#1F4FC7] px-4 text-sm font-semibold text-white hover:bg-[#163B96] disabled:opacity-60"
        >
          Salva orario
        </button>
        <button type="button" onClick={onDone} className={secondary}>
          Annulla
        </button>
      </div>
    </form>
  );
}

function ClosureItem({ closure }: { closure: ClosureRow }) {
  const { pending, error, run } = useAdminAction();
  return (
    <li className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span>
          {formatClosure(closure.day)}
          {closure.label && <span className="text-[#5B626D]"> · {closure.label}</span>}
        </span>
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => removeClosure(closure.day))}
          aria-label={`Rimuovi chiusura del ${formatClosure(closure.day)}`}
          className="min-h-10 rounded-lg px-2.5 text-[13px] text-[#9B2C2C] hover:bg-[#FCEDED] disabled:opacity-50"
        >
          Rimuovi
        </button>
      </div>
      <ActionError message={error} />
    </li>
  );
}

function AddClosureForm() {
  const [day, setDay] = useState("");
  const [label, setLabel] = useState("");
  const { pending, error, run } = useAdminAction();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run(() => addClosure(day, label), () => {
          setDay("");
          setLabel("");
        });
      }}
      className="flex flex-col gap-2"
    >
      <label htmlFor="chiusura" className="text-sm font-semibold">
        Aggiungi chiusura aziendale
      </label>
      <input id="chiusura" type="date" required value={day} onChange={(e) => setDay(e.target.value)} className={fieldClass} />
      <input
        type="text"
        aria-label="Descrizione della chiusura (facoltativa)"
        placeholder="Descrizione (facoltativa)"
        maxLength={100}
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        className={fieldClass}
      />
      <ActionError message={error} />
      <button type="submit" disabled={pending} className={secondary}>
        Aggiungi chiusura
      </button>
    </form>
  );
}

export function WorkHoursPanel({ workHours, closures }: { workHours: WorkHours; closures: ClosureRow[] }) {
  const [editing, setEditing] = useState(false);
  return (
    <section
      aria-label="Orario lavorativo"
      className="flex min-w-0 flex-[1_1_300px] flex-col gap-3.5 rounded-[14px] border border-[#E3E6EB] bg-white p-6"
    >
      <h2 className="m-0 text-lg font-semibold">Orario lavorativo</h2>
      {editing ? (
        <WorkHoursForm initial={workHours} onDone={() => setEditing(false)} />
      ) : (
        <>
          <div className="text-sm leading-[1.7] text-[#3D434D]">
            {daysLabel(workHours.days)} · {workHours.ranges.map((r) => `${r.from}–${r.to}`).join(" e ")}
            <br />
            Festività italiane escluse
          </div>
          <button type="button" onClick={() => setEditing(true)} className={secondary}>
            Modifica orario
          </button>
        </>
      )}

      <div className="mt-2 flex flex-col gap-3 border-t border-[#EEF0F3] pt-4">
        <h3 className="m-0 text-[15px] font-semibold">Chiusure aziendali</h3>
        {closures.length === 0 ? (
          <p className="m-0 text-sm text-[#5B626D]">Nessuna chiusura programmata.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {closures.map((c) => (
              <ClosureItem key={c.day} closure={c} />
            ))}
          </ul>
        )}
        <AddClosureForm />
      </div>
    </section>
  );
}
