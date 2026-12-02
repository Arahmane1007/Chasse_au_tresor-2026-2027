"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { createTeamAction, joinTeamAction, loginAction, registerAction, type ActionResult } from "./jeu-actions";

type GameAction = (state: ActionResult, form: FormData) => Promise<ActionResult>;

function GameForm({ action, label, children }: { action: GameAction; label: string; children: (state: ActionResult) => ReactNode }) {
  const [state, submit, pending] = useActionState(action, null);
  return (
    <form className="game-form" action={submit} aria-busy={pending}>
      {children(state)}
      {state?.error && <p className="game-error" role="alert">{state.error}</p>}
      <button className="game-button" disabled={pending}>{pending ? "En cours…" : label}</button>
    </form>
  );
}

export function ChefForm({ registration, qr, edition }: { registration: boolean; qr?: string; edition?: string }) {
  return (
    <GameForm action={registration ? registerAction : loginAction} label={registration ? "Créer mon compte" : "Se connecter"}>
      {(state) => (
        <>
          {qr && <input type="hidden" name="qr" value={qr} />}
          {edition && <input type="hidden" name="edition" value={edition} />}
          <label>
            {registration ? "Pseudo" : "Pseudo ou e-mail"}
            <input
              key={state?.username}
              name="pseudo"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              defaultValue={state?.username}
              required
            />
          </label>
          <label>
            Mot de passe
            <input
              name="password"
              type="password"
              autoComplete={registration ? "new-password" : "current-password"}
              minLength={registration ? 5 : undefined}
              maxLength={256}
              required
            />
          </label>
          {registration && <p className="game-hint">5 caractères minimum. Les espaces sont autorisés dans le mot de passe.</p>}
        </>
      )}
    </GameForm>
  );
}

export function TeamForm({ qr, edition }: { qr?: string; edition: string }) {
  return (
    <GameForm action={createTeamAction} label="Créer l’équipe">
      {() => (
        <>
          {qr && <input type="hidden" name="qr" value={qr} />}
          <input type="hidden" name="edition" value={edition} />
          <label>
            Nom de l’équipe
            <input name="teamName" minLength={3} maxLength={48} required />
          </label>
        </>
      )}
    </GameForm>
  );
}

export function JoinForm() {
  const [state, submit, pending] = useActionState(joinTeamAction, null);
  const form = useRef<HTMLFormElement>(null);
  const token = useRef<HTMLInputElement>(null);
  const lastToken = useRef<string>(undefined);

  useEffect(() => {
    function submitInvitation() {
      const invitationToken = window.location.hash.slice(1);
      if (lastToken.current === invitationToken || !form.current || !token.current) return;

      lastToken.current = invitationToken;
      token.current.value = invitationToken;
      form.current.requestSubmit();
    }

    submitInvitation();
    window.addEventListener("hashchange", submitInvitation);
    return () => window.removeEventListener("hashchange", submitInvitation);
  }, []);

  return (
    <form ref={form} action={submit} className="game-form" aria-busy={pending}>
      <input ref={token} type="hidden" name="token" />
      {state?.error
        ? <p className="game-error" role="alert">{state.error}</p>
        : <p role="status">Ouverture de ton invitation…</p>}
      <noscript>Active JavaScript, puis rouvre le lien d’invitation.</noscript>
    </form>
  );
}
