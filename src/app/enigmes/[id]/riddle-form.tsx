"use client";

import { useState, type SubmitEvent } from "react";
import { sendGameCommand } from "../../game-request";

export function RiddleForm({ riddleId }: { riddleId: string }) {
  const [clue, setClue] = useState<string>();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const answer = new FormData(event.currentTarget).get("answer");
    setPending(true);
    setError(undefined);
    try {
      const { ok, result } = await sendGameCommand({ action: "answer", riddleId, answer });
      if (ok) setClue(result.clue);
      else setError(result.error ?? "Impossible de vérifier la réponse.");
    } catch {
      setError("Réponse à confirmer. Réessaie dès que tu es connecté.");
    } finally {
      setPending(false);
    }
  }

  if (clue !== undefined) {
    return <section className="game-card" role="status"><h2>Indice obtenu</h2><p>{clue}</p></section>;
  }

  return (
    <form className="game-form" method="post" onSubmit={submit} aria-busy={pending}>
      <label>Ta réponse<input name="answer" maxLength={256} autoComplete="off" required /></label>
      {error && <p className="game-error" role="alert">{error}</p>}
      <button className="game-button" disabled={pending}>{pending ? "Vérification…" : "Vérifier ma réponse"}</button>
    </form>
  );
}
