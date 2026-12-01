"use client";

import { useId, useState } from "react";

export type Colleague = { email: string; name: string };

const MAX_SUGGESTIONS = 6;
const norm = (s: string) => s.trim().toLowerCase();

/** Scelta dei partecipanti solo dalla rubrica aziendale (nessun indirizzo libero). */
export function AttendeePicker({
  colleagues,
  selected,
  max,
  onChange,
}: {
  colleagues: Colleague[];
  selected: Colleague[];
  max: number;
  onChange: (next: Colleague[]) => void;
}) {
  const [query, setQuery] = useState("");
  const inputId = useId();
  const listId = useId();
  const full = selected.length >= max;

  const q = norm(query);
  const chosen = new Set(selected.map((c) => c.email));
  const suggestions = q
    ? colleagues
        .filter((c) => !chosen.has(c.email) && (norm(c.name).includes(q) || c.email.includes(q)))
        .slice(0, MAX_SUGGESTIONS)
    : [];

  function add(c: Colleague) {
    if (full || chosen.has(c.email)) return;
    onChange([...selected, c]);
    setQuery("");
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-semibold">
        Partecipanti
      </label>
      <div className="relative">
        <div className="box-border flex min-h-11 flex-wrap items-center gap-1.5 rounded-[10px] border border-[#CBD1DA] bg-white p-2 focus-within:border-[#1F4FC7]">
          {selected.map((c) => (
            <span
              key={c.email}
              className="inline-flex items-center gap-1 rounded-full bg-[#EEF1F5] py-1 pl-2.5 pr-1.5 text-sm"
            >
              {c.name}
              <button
                type="button"
                aria-label={`Rimuovi ${c.name}`}
                onClick={() => onChange(selected.filter((s) => s.email !== c.email))}
                className="h-7 w-7 rounded-full text-[#5B626D] hover:bg-[#DDE1E7]"
              >
                ×
              </button>
            </span>
          ))}
          <input
            id={inputId}
            type="text"
            value={query}
            disabled={full}
            autoComplete="off"
            role="combobox"
            aria-expanded={suggestions.length > 0}
            aria-controls={listId}
            placeholder={full ? `Massimo ${max} partecipanti` : "Aggiungi collega…"}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (suggestions[0]) add(suggestions[0]);
              } else if (e.key === "Backspace" && query === "" && selected.length > 0) {
                onChange(selected.slice(0, -1));
              }
            }}
            className="min-w-[120px] flex-1 border-0 p-1.5 text-[15px] outline-none disabled:bg-transparent"
          />
        </div>
        {suggestions.length > 0 && (
          <ul
            id={listId}
            role="listbox"
            className="absolute inset-x-0 top-full z-10 m-0 mt-1 list-none rounded-[10px] border border-[#E3E6EB] bg-white p-1 shadow-[0_4px_12px_rgba(20,22,26,0.08)]"
          >
            {suggestions.map((c) => (
              <li key={c.email} role="option" aria-selected={false}>
                <button
                  type="button"
                  onClick={() => add(c)}
                  className="flex min-h-11 w-full flex-col items-start justify-center rounded-lg px-3 text-left hover:bg-[#F5F6F8]"
                >
                  <span className="text-[15px]">{c.name}</span>
                  <span className="text-[13px] text-[#5B626D]">{c.email}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {q && suggestions.length === 0 && !full && (
          <p className="m-0 mt-1 text-[13px] text-[#5B626D]">Nessun collega trovato.</p>
        )}
      </div>
      <span className="text-[13px] text-[#5B626D]">Solo colleghi dell&apos;azienda.</span>
    </div>
  );
}
