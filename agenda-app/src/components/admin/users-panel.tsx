"use client";

import { useId, useState } from "react";
import { addAllowedUser, addDemoColleague, setUserActive, setUserRole } from "@/app/(app)/admin/actions";
import { ActionError, useAdminAction } from "./use-admin-action";

export type AdminUserRow = {
  email: string;
  fullName: string;
  role: "user" | "admin";
  active: boolean;
  /** false = collega demo: è in rubrica ma non può accedere. */
  canLogin: boolean;
  /** Calendario Google della persona; null = quello dell'email. */
  calendarId: string | null;
};

const fieldClass =
  "min-h-11 rounded-[10px] border border-[#CBD1DA] bg-white px-3 text-[15px] focus:border-[#1F4FC7] focus:outline-none";
const smallButton =
  "min-h-10 rounded-lg border border-[#CBD1DA] bg-white px-3 text-[13px] hover:bg-[#F5F6F8] disabled:cursor-not-allowed disabled:opacity-50";

function AddUserForm({ onDone }: { onDone: () => void }) {
  const ids = { email: useId(), name: useId(), role: useId() };
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<"user" | "admin">("user");
  const { pending, error, run } = useAdminAction();

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run(() => addAllowedUser({ email, fullName, role }), onDone);
      }}
      className="flex flex-col gap-3 rounded-[10px] bg-[#F5F6F8] p-4"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={ids.name} className="text-sm font-semibold">
            Nome e cognome
          </label>
          <input id={ids.name} required maxLength={120} value={fullName} onChange={(e) => setFullName(e.target.value)} className={fieldClass} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={ids.email} className="text-sm font-semibold">
            Email Google
          </label>
          <input
            id={ids.email}
            type="email"
            required
            placeholder="nome@gmail.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={fieldClass}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={ids.role} className="text-sm font-semibold">
            Ruolo
          </label>
          <select id={ids.role} value={role} onChange={(e) => setRole(e.target.value as "user" | "admin")} className={fieldClass}>
            <option value="user">Utente</option>
            <option value="admin">Admin</option>
          </select>
        </div>
      </div>
      <ActionError message={error} />
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending}
          className="min-h-11 rounded-[10px] bg-[#1F4FC7] px-4 text-sm font-semibold text-white hover:bg-[#163B96] disabled:opacity-60"
        >
          Aggiungi
        </button>
        <button type="button" onClick={onDone} className="min-h-11 rounded-[10px] border border-[#CBD1DA] bg-white px-4 text-sm">
          Chiudi
        </button>
      </div>
    </form>
  );
}

function AddDemoColleagueForm({ onDone }: { onDone: () => void }) {
  const ids = { name: useId(), calendar: useId(), hint: useId() };
  const [fullName, setFullName] = useState("");
  const [calendarId, setCalendarId] = useState("");
  const { pending, error, run } = useAdminAction();

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run(() => addDemoColleague({ fullName, calendarId }), onDone);
      }}
      className="flex flex-col gap-3 rounded-[10px] bg-[#F5F6F8] p-4"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={ids.name} className="text-sm font-semibold">
            Nome del collega
          </label>
          <input id={ids.name} required maxLength={120} value={fullName} onChange={(e) => setFullName(e.target.value)} className={fieldClass} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={ids.calendar} className="text-sm font-semibold">
            ID calendario Google
          </label>
          <input
            id={ids.calendar}
            required
            minLength={3}
            maxLength={254}
            pattern="[A-Za-z0-9._@+\-]{3,254}"
            placeholder="xxxx@group.calendar.google.com"
            aria-describedby={ids.hint}
            value={calendarId}
            onChange={(e) => setCalendarId(e.target.value)}
            className={fieldClass}
          />
        </div>
      </div>
      <p id={ids.hint} className="m-0 text-[13px] text-[#5B626D]">
        Il collega demo non può accedere: la sua disponibilità si legge da questo calendario
        (Google Calendar → Impostazioni del calendario → ID calendario).
      </p>
      <ActionError message={error} />
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending}
          className="min-h-11 rounded-[10px] bg-[#1F4FC7] px-4 text-sm font-semibold text-white hover:bg-[#163B96] disabled:opacity-60"
        >
          Aggiungi
        </button>
        <button type="button" onClick={onDone} className="min-h-11 rounded-[10px] border border-[#CBD1DA] bg-white px-4 text-sm">
          Chiudi
        </button>
      </div>
    </form>
  );
}

function UserRow({ user, isSelf }: { user: AdminUserRow; isSelf: boolean }) {
  const { pending, error, run } = useAdminAction();
  const deactivate = () => {
    const effect = user.canLogin
      ? "Le sue sessioni verranno chiuse."
      : "Non comparirà più nella rubrica né nella ricerca degli orari.";
    if (window.confirm(`Disattivare ${user.fullName}? ${effect}`)) {
      run(() => setUserActive(user.email, false));
    }
  };
  return (
    <>
      <tr className="border-b border-[#EEF0F3]">
        <td className="px-2 py-3">
          {user.fullName}
          {isSelf && <span className="text-[#5B626D]"> (tu)</span>}
        </td>
        <td className="px-2 py-3 text-[#3D434D]">{user.email}</td>
        <td className="break-all px-2 py-3 text-[#3D434D]">
          {user.calendarId ?? <span className="text-[#5B626D]">Dall&apos;email</span>}
        </td>
        <td className="px-2 py-3">
          {!user.canLogin ? (
            <span title="Senza accesso" className="rounded-md bg-[#F1EDE4] px-2 py-1 font-semibold text-[#6B5A2E]">
              Collega demo
            </span>
          ) : user.role === "admin" ? (
            <span className="rounded-md bg-[#EAF0FC] px-2 py-1 font-semibold text-[#1F4FC7]">Admin</span>
          ) : (
            "Utente"
          )}
        </td>
        <td className={`px-2 py-3 ${user.active ? "" : "text-[#5B626D]"}`}>{user.active ? "Attivo" : "Disattivato"}</td>
        <td className="px-2 py-3">
          <div className="flex flex-wrap justify-end gap-1.5">
            {user.canLogin && (
              <button
                type="button"
                disabled={pending || isSelf}
                onClick={() => run(() => setUserRole(user.email, user.role === "admin" ? "user" : "admin"))}
                className={smallButton}
              >
                {user.role === "admin" ? "Rendi utente" : "Rendi admin"}
              </button>
            )}
            {user.active ? (
              <button type="button" disabled={pending || isSelf} onClick={deactivate} className={smallButton}>
                Disattiva
              </button>
            ) : (
              <button type="button" disabled={pending} onClick={() => run(() => setUserActive(user.email, true))} className={smallButton}>
                Riattiva
              </button>
            )}
          </div>
        </td>
      </tr>
      {error && (
        <tr>
          <td colSpan={6} className="px-2 pb-3">
            <ActionError message={error} />
          </td>
        </tr>
      )}
    </>
  );
}

export function UsersPanel({ users, selfEmail }: { users: AdminUserRow[]; selfEmail: string }) {
  const [adding, setAdding] = useState<"user" | "demo" | null>(null);
  return (
    <section
      aria-label="Utenti ammessi"
      className="flex min-w-0 flex-[2_1_520px] flex-col gap-4 rounded-[14px] border border-[#E3E6EB] bg-white p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="m-0 text-lg font-semibold">
          Utenti ammessi <span className="font-normal text-[#5B626D]">· {users.length}</span>
        </h2>
        {!adding && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setAdding("demo")}
              className="min-h-11 rounded-[10px] border border-[#CBD1DA] bg-white px-4 text-sm font-semibold hover:bg-[#F5F6F8]"
            >
              Aggiungi collega demo
            </button>
            <button
              type="button"
              onClick={() => setAdding("user")}
              className="min-h-11 rounded-[10px] bg-[#1F4FC7] px-4 text-sm font-semibold text-white hover:bg-[#163B96]"
            >
              Aggiungi utente
            </button>
          </div>
        )}
      </div>
      {adding === "user" && <AddUserForm onDone={() => setAdding(null)} />}
      {adding === "demo" && <AddDemoColleagueForm onDone={() => setAdding(null)} />}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#E3E6EB] text-left text-[#5B626D]">
              <th className="px-2 py-2.5 font-semibold">Nome</th>
              <th className="px-2 py-2.5 font-semibold">Email</th>
              <th className="px-2 py-2.5 font-semibold">Calendario</th>
              <th className="px-2 py-2.5 font-semibold">Ruolo</th>
              <th className="px-2 py-2.5 font-semibold">Stato</th>
              <th className="px-2 py-2.5 font-semibold">
                <span className="sr-only">Azioni</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <UserRow key={u.email} user={u} isSelf={u.email.toLowerCase() === selfEmail.toLowerCase()} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
