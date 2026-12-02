"use client";

import Link from "next/link";
import { useActionState } from "react";
import { activateAction } from "./actions";

type ActivationResult = Awaited<ReturnType<typeof activateAction>>;

async function submitActivation(_: ActivationResult | null, form: FormData) {
  form.set("token", window.location.hash.slice(1));
  const result = await activateAction(form);
  if (result.ok) window.history.replaceState(null, "", window.location.pathname + window.location.search);
  return result;
}

export function ActivationForm() {
  const [state, action, pending] = useActionState(submitActivation, null);
  if (state?.ok) {
    return (
      <div className="stack">
        <p className="game-status" role="status">{state.message}</p>
        <Link className="game-button game-button-full" href="/depart">Se connecter</Link>
      </div>
    );
  }

  return (
    <form className="game-form" action={action} aria-busy={pending}>
      <label>
        Pseudo (facultatif)
        <input
          name="username"
          minLength={3}
          maxLength={32}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="Laisse vide pour conserver le pseudo attribué"
        />
      </label>
      <p className="game-hint">3 à 32 caractères (lettres, chiffres, ., -, _). Tu pourras aussi te connecter avec ton e-mail.</p>
      <label>
        Mot de passe
        <input name="password" type="password" autoComplete="new-password" minLength={5} maxLength={256} required />
      </label>
      <label>
        Confirmer le mot de passe
        <input name="confirmation" type="password" autoComplete="new-password" minLength={5} maxLength={256} required />
      </label>
      <p className="game-hint">5 caractères minimum.</p>
      {state && <p className="game-error" role="alert">{state.message}</p>}
      <button className="game-button game-button-full" disabled={pending}>
        {pending ? "Activation en cours…" : "Activer mon compte"}
      </button>
      <noscript>Active JavaScript, puis rouvre ton lien d’activation.</noscript>
    </form>
  );
}
