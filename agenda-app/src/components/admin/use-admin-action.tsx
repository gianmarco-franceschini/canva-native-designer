"use client";

import { useState, useTransition } from "react";
import type { ActionResult } from "@/app/(app)/admin/actions";

const MSG_GENERIC = "Operazione non riuscita, riprova.";

/** Esegue una Server Action di amministrazione tenendo stato di attesa ed errore. */
export function useAdminAction() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run(fn: () => Promise<ActionResult>, onOk?: () => void) {
    startTransition(async () => {
      setError(null);
      try {
        const r = await fn();
        if (r.ok) onOk?.();
        else setError(r.error);
      } catch {
        setError(MSG_GENERIC);
      }
    });
  }

  return { pending, error, run };
}

export function ActionError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="rounded-[10px] border border-[#EFC3C3] bg-[#FCEDED] px-3.5 py-3 text-sm text-[#7A1E1E]">
      {message}
    </div>
  );
}
