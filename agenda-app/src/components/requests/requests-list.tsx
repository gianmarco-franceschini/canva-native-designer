"use client";

import { useRef, useState } from "react";
import { formatRange } from "@/components/chat/format";
import { cancelRequestApi, confirmRequestApi } from "@/components/request-api";
import type { RequestStatus } from "@/lib/db/repo";
import { safeCalendarLink } from "@/lib/requests/calendar-link";

export type RequestItem = {
  id: string;
  title: string;
  start: string;
  end: string;
  status: RequestStatus;
  attendees: string[];
  hadConflicts: boolean;
  /** Già filtrato: solo https su google.com. */
  link: string | null;
  past: boolean;
};

type Filter = "all" | "pending" | "confirmed" | "cancelled";

const FILTERS: { id: Filter; label: string; match: (s: RequestStatus) => boolean }[] = [
  { id: "all", label: "Tutte", match: () => true },
  { id: "pending", label: "Da confermare", match: (s) => s === "pending" || s === "confirming" },
  { id: "confirmed", label: "Confermate", match: (s) => s === "confirmed" },
  { id: "cancelled", label: "Annullate", match: (s) => s === "cancelled" },
];

const pill = "rounded-full px-2.5 py-1.5 text-[13px] font-semibold";

function StatusBadge({ item }: { item: RequestItem }) {
  switch (item.status) {
    case "pending":
      return <span className={`${pill} bg-[#EAF0FC] text-[#1F4FC7]`}>Da confermare</span>;
    case "confirming":
      return <span className={`${pill} bg-[#EAF0FC] text-[#1F4FC7]`}>In conferma</span>;
    case "confirmed":
      return item.hadConflicts ? (
        <span className={`${pill} bg-[#FDEEE2] text-[#9A4A0E]`}>Confermata · conflitto</span>
      ) : (
        <span className={`${pill} bg-[#E6F4EC] text-[#17663A]`}>Confermata</span>
      );
    case "cancelled":
      return <span className={`${pill} bg-[#EEF1F5] text-[#3D434D]`}>Annullata</span>;
    case "failed":
      return <span className={`${pill} bg-[#FCEDED] text-[#7A1E1E]`}>Non riuscita</span>;
  }
}

const buttonBase =
  "min-h-11 rounded-[10px] px-3.5 text-sm disabled:cursor-not-allowed disabled:opacity-60";
const primary = `${buttonBase} bg-[#1F4FC7] font-semibold text-white hover:bg-[#163B96]`;
const secondary = `${buttonBase} border border-[#CBD1DA] bg-white text-[#14161A] hover:bg-[#F5F6F8]`;
const warning = `${buttonBase} border border-[#B85A14] bg-white font-semibold text-[#8A420C] hover:bg-[#FDF5EE]`;
const danger = `${buttonBase} border border-[#E3B5B5] bg-white font-semibold text-[#9B2C2C] hover:bg-[#FCEDED]`;

function RequestRow({ item, onChange }: { item: RequestItem; onChange: (next: RequestItem) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const inFlight = useRef(false);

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

  const confirm = (allowConflict: boolean) =>
    run(async () => {
      const r = await confirmRequestApi(item.id, allowConflict);
      if (r.status === "confirmed") {
        onChange({ ...item, status: "confirmed", link: safeCalendarLink(r.htmlLink), hadConflicts: allowConflict });
      } else if (r.status === "conflict") {
        setConflict(true);
        setError("Uno o più partecipanti hanno un impegno in questo orario. Puoi confermare comunque.");
      } else if (r.status === "error") setError(r.message);
    });

  const cancel = () => {
    if (
      item.status === "confirmed" &&
      !window.confirm("Annullare la riunione? L'evento verrà rimosso da Google Calendar.")
    ) {
      return;
    }
    return run(async () => {
      const r = await cancelRequestApi(item.id);
      if (r.status === "cancelled") onChange({ ...item, status: "cancelled", link: null });
      else if (r.status === "error") setError(r.message);
    });
  };

  const muted = item.status === "cancelled" || item.status === "failed";
  const who = item.attendees.join(", ");

  return (
    <article
      aria-busy={busy}
      className={`flex flex-wrap items-center gap-4 rounded-[14px] border border-[#E3E6EB] bg-white px-5 py-[18px] ${muted ? "opacity-85" : ""}`}
    >
      <div className="min-w-0 flex-[1_1_320px]">
        <div className={`text-base font-semibold ${muted ? "text-[#3D434D]" : ""}`}>{item.title}</div>
        <div className="mt-1 text-sm text-[#5B626D]">
          {formatRange(item.start, item.end)}
          {who && ` · ${who}`}
        </div>
      </div>
      <StatusBadge item={item} />
      <div className="flex flex-wrap gap-2">
        {item.status === "pending" && !item.past && (
          <button type="button" disabled={busy} onClick={() => confirm(conflict)} className={conflict ? warning : primary}>
            {conflict ? "Conferma comunque" : "Conferma"}
          </button>
        )}
        {item.status === "pending" && (
          <button type="button" disabled={busy} onClick={cancel} className={secondary}>
            Annulla
          </button>
        )}
        {item.status === "confirmed" && item.link && (
          <a
            href={item.link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center rounded-[10px] border border-[#CBD1DA] px-3.5 text-sm no-underline"
          >
            Apri in Google Calendar
          </a>
        )}
        {item.status === "confirmed" && !item.past && (
          <button type="button" disabled={busy} onClick={cancel} className={danger}>
            Annulla riunione
          </button>
        )}
      </div>
      {item.status === "pending" && item.past && (
        <p className="m-0 w-full text-[13px] text-[#5B626D]">L&apos;orario è passato: non è più confermabile.</p>
      )}
      {error && (
        <div
          role="alert"
          className="w-full rounded-[10px] border border-[#EFC3C3] bg-[#FCEDED] px-3.5 py-3 text-sm text-[#7A1E1E]"
        >
          {error}
        </div>
      )}
    </article>
  );
}

export function RequestsList({ initial }: { initial: RequestItem[] }) {
  const [items, setItems] = useState(initial);
  const [filter, setFilter] = useState<Filter>("all");
  const match = FILTERS.find((f) => f.id === filter)!.match;
  const visible = items.filter((i) => match(i.status));

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="m-0 text-[28px] font-bold">Le mie richieste</h1>
        <div role="group" aria-label="Filtra per stato" className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={
                filter === f.id
                  ? "min-h-10 rounded-full bg-[#14161A] px-3.5 text-sm text-white"
                  : "min-h-10 rounded-full border border-[#CBD1DA] bg-white px-3.5 text-sm text-[#14161A] hover:bg-[#F5F6F8]"
              }
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {visible.length === 0 ? (
          <p className="m-0 rounded-[14px] border border-[#E3E6EB] bg-white px-5 py-6 text-sm text-[#5B626D]">
            {items.length === 0
              ? "Non hai ancora richieste. Creane una da «Nuova riunione» o con l'assistente."
              : "Nessuna richiesta con questo stato."}
          </p>
        ) : (
          visible.map((item) => (
            <RequestRow
              key={item.id}
              item={item}
              onChange={(next) => setItems((list) => list.map((i) => (i.id === next.id ? next : i)))}
            />
          ))
        )}
      </div>
    </>
  );
}
