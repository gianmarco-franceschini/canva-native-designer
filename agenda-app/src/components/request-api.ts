// Chiamate del browser alle route di conferma/annullamento (`/api/requests/:id/*`).

export type Conflict = { email: string; start: string; end: string };

export type RequestApiResult =
  | { status: "confirmed"; htmlLink?: unknown }
  | { status: "cancelled" }
  | { status: "conflict"; conflicts: Conflict[] }
  | { status: "error"; message: string };

const MSG_NETWORK = "Impossibile contattare il server, riprova.";
const MSG_SESSION = "Sessione scaduta: ricarica la pagina e accedi di nuovo.";
const MSG_GENERIC = "Operazione non riuscita, riprova.";

async function post(url: string, body?: unknown): Promise<RequestApiResult> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });
  } catch {
    return { status: "error", message: MSG_NETWORK };
  }
  if (res.status === 401) return { status: "error", message: MSG_SESSION };
  const data = (await res.json().catch(() => null)) as Partial<RequestApiResult> & { message?: string };
  if (data?.status === "confirmed" || data?.status === "cancelled") return data as RequestApiResult;
  if (data?.status === "conflict" && Array.isArray(data.conflicts)) return data as RequestApiResult;
  return {
    status: "error",
    message: typeof data?.message === "string" ? data.message : MSG_GENERIC,
  };
}

const base = (id: string) => `/api/requests/${encodeURIComponent(id)}`;

export const confirmRequestApi = (id: string, allowConflict: boolean) =>
  post(`${base(id)}/confirm`, { allowConflict });

export const cancelRequestApi = (id: string) => post(`${base(id)}/cancel`);
