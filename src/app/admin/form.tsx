"use client";

import { startTransition, useActionState, useEffect, useRef, type ReactNode, type SubmitEvent } from "react";
import { useRouter } from "next/navigation";
import type { ActionResult } from "./actions";

type Action = (state: ActionResult, form: FormData) => Promise<ActionResult>;

export function AdminForm({ action, label, children, resetOnSuccess = false }: {
  action: Action;
  label: string;
  children?: ReactNode;
  resetOnSuccess?: boolean;
}) {
  const [result, submit, pending] = useActionState(action, null);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (result?.ok && resetOnSuccess) form.current?.reset();
  }, [result, resetOnSuccess]);

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    // Conserver les saisies quand le serveur refuse l’enregistrement.
    const fields = new FormData(event.currentTarget);
    startTransition(() => submit(fields));
  }

  return (
    <form className="game-form" action={submit} onSubmit={handleSubmit} ref={form} aria-busy={pending}>
      {children}
      {result && (
        <p role={result.ok ? "status" : "alert"} className={result.ok ? "game-status" : "game-error"}>
          {result.message}
        </p>
      )}
      <button className="game-button" disabled={pending}>{pending ? "En cours…" : label}</button>
    </form>
  );
}

export function RefreshPilotage({ live }: { live: boolean }) {
  const router = useRouter();

  useEffect(() => {
    if (!live) return;
    function refresh() {
      if (!document.hidden) router.refresh();
    }
    const timer = window.setInterval(refresh, 10_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [live, router]);

  return (
    <button className="game-button game-button-secondary" type="button" onClick={() => router.refresh()}>
      Actualiser le pilotage
    </button>
  );
}
