"use client";

import { useId, useState } from "react";
import { addAllowedUser, setUserActive, setUserRole } from "@/app/(app)/admin/actions";
import { ActionError, useAdminAction } from "./use-admin-action";

export type AdminUserRow = { email: string; fullName: string; role: "user" | "admin"; active: boolean };

const fieldClass =
  "min-h-11 rounded-[10px] border border-[#CBD1DA] bg-white px-3 text-[15px] focus:border-[#1F4FC7] focus:outline-none";
const smallButton =
  "min-h-10 rounded-lg border border-[#CBD1DA] bg-white px-3 text-[13px] hover:bg-[#F5F6F8] disabled:cursor-not-allowed disabled:opacity-50";

function AddUserForm({ domain, onDone }: { domain: string; onDone: () => void }) {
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
            Email aziendale
          </label>
          <input
            id={ids.email}
            type="email"
            required
            placeholder={`nome@${domain}`}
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

function UserRow({ user, isSelf }: { user: AdminUserRow; isSelf: boolean }) {
  const { pending, error, run } = useAdminAction();
  const deactivate = () => {
    if (window.confirm(`Disattivare ${user.fullName}? Le sue sessioni verranno chiuse.`)) {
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
        <td className="px-2 py-3">
          {user.role === "admin" ? (
            <span className="rounded-md bg-[#EAF0FC] px-2 py-1 font-semibold text-[#1F4FC7]">Admin</span>
          ) : (
            "Utente"
          )}
        </td>
        <td className={`px-2 py-3 ${user.active ? "" : "text-[#5B626D]"}`}>{user.active ? "Attivo" : "Disattivato"}</td>
        <td className="px-2 py-3">
          <div className="flex flex-wrap justify-end gap-1.5">
            <button
              type="button"
              disabled={pending || isSelf}
              onClick={() => run(() => setUserRole(user.email, user.role === "admin" ? "user" : "admin"))}
              className={smallButton}
            >
              {user.role === "admin" ? "Rendi utente" : "Rendi admin"}
            </button>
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
          <td colSpan={5} className="px-2 pb-3">
            <ActionError message={error} />
          </td>
        </tr>
      )}
    </>
  );
}

export function UsersPanel({ users, selfEmail, domain }: { users: AdminUserRow[]; selfEmail: string; domain: string }) {
  const [adding, setAdding] = useState(false);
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
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="min-h-11 rounded-[10px] bg-[#1F4FC7] px-4 text-sm font-semibold text-white hover:bg-[#163B96]"
          >
            Aggiungi utente
          </button>
        )}
      </div>
      {adding && <AddUserForm domain={domain} onDone={() => setAdding(false)} />}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-[#E3E6EB] text-left text-[#5B626D]">
              <th className="px-2 py-2.5 font-semibold">Nome</th>
              <th className="px-2 py-2.5 font-semibold">Email</th>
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
