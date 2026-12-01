import { formatTime } from "@/components/chat/format";
import { TIME_ZONE } from "@/lib/scheduling/types";

export type TimelineRow = { email: string; label: string; unreadable: boolean };
type Iso = { start: string; end: string };

// Finestra visualizzata (ora di Roma): copre l'orario lavorativo predefinito con margine.
const WINDOW_START = 8 * 60;
const WINDOW_END = 19 * 60;
const TICKS = [9, 11, 13, 15, 17];

const partsFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function romeMinutes(d: Date): number {
  const parts = partsFmt.formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return get("hour") * 60 + get("minute");
}

const pct = (min: number) => ((min - WINDOW_START) / (WINDOW_END - WINDOW_START)) * 100;

/** Blocchi occupati del giorno [dayStart, dayEnd) in minuti di Roma, ritagliati alla finestra. */
function blocks(list: Iso[], dayStart: Date, dayEnd: Date) {
  const out: { from: number; to: number; label: string }[] = [];
  for (const i of list) {
    const s = new Date(Math.max(new Date(i.start).getTime(), dayStart.getTime()));
    const e = new Date(Math.min(new Date(i.end).getTime(), dayEnd.getTime()));
    if (e <= s) continue;
    const from = s.getTime() === dayStart.getTime() ? 0 : romeMinutes(s);
    const to = e.getTime() === dayEnd.getTime() ? 24 * 60 : romeMinutes(e);
    const a = Math.max(from, WINDOW_START);
    const b = Math.min(to, WINDOW_END);
    if (b > a) out.push({ from: a, to: b, label: `${formatTime(s.toISOString())}–${formatTime(e.toISOString())}` });
  }
  return out;
}

/** Timeline libero/occupato: solo blocchi, nessun titolo o dettaglio degli impegni. */
export function BusyTimeline({
  rows,
  busy,
  dayStart,
  dayEnd,
}: {
  rows: TimelineRow[];
  busy: Record<string, Iso[]>;
  dayStart: Date;
  dayEnd: Date;
}) {
  return (
    <div className="flex flex-col gap-2.5 text-[13px]">
      <div className="grid grid-cols-[110px_minmax(0,1fr)] items-center gap-2.5 text-[#5B626D]" aria-hidden="true">
        <span />
        <div className="relative h-4">
          {TICKS.map((h) => (
            <span key={h} className="absolute -translate-x-1/2" style={{ left: `${pct(h * 60)}%` }}>
              {h}
            </span>
          ))}
        </div>
      </div>
      {rows.map((row) => {
        const list = blocks(busy[row.email] ?? [], dayStart, dayEnd);
        const summary = row.unreadable
          ? "calendario non leggibile, considerato occupato"
          : list.length === 0
            ? "libero"
            : `occupato ${list.map((b) => b.label).join(", ")}`;
        return (
          <div key={row.email} className="grid grid-cols-[110px_minmax(0,1fr)] items-center gap-2.5">
            <span className="truncate" title={row.label}>
              {row.label}
            </span>
            <div className="relative h-6 rounded-md bg-[#EEF1F5]" role="img" aria-label={`${row.label}: ${summary}`}>
              {list.map((b, i) => (
                <span
                  key={i}
                  className="absolute inset-y-0 rounded-md bg-[#7A8391]"
                  style={{ left: `${pct(b.from)}%`, width: `${pct(b.to) - pct(b.from)}%` }}
                />
              ))}
            </div>
          </div>
        );
      })}
      <div className="flex gap-4 pt-1 text-[#5B626D]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-[3px] bg-[#7A8391]" />
          Occupato
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-[3px] border border-[#CBD1DA] bg-[#EEF1F5]" />
          Libero
        </span>
      </div>
    </div>
  );
}
