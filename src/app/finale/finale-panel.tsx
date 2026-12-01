"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition, type SubmitEvent } from "react";
import { sendGameCommand } from "../game-request";

type Decision = { action: "close"; editionId: string } | { action: "arrive"; editionId: string; teamId: string };
const decisionChanged = "piste-finale-decision";

function subscribe(callback: () => void) {
  window.addEventListener(decisionChanged, callback);
  return () => window.removeEventListener(decisionChanged, callback);
}

function storedDecision(key: string) {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function parseDecision(raw: string | null): Decision | undefined {
  if (!raw) return;
  try {
    const data = JSON.parse(raw);
    if (data && typeof data.editionId === "string" &&
      (data.action === "close" || (data.action === "arrive" && typeof data.teamId === "string"))) return data;
  } catch {
    return;
  }
}

export function FinalePanel({ accountId, editionId, open, canValidate, candidates }: {
  accountId: string;
  editionId: string;
  open: boolean;
  canValidate: boolean;
  candidates: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [refreshing, refresh] = useTransition();
  const [pending, setPending] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [error, setError] = useState<string>();
  const [receipt, setReceipt] = useState<string>();
  const [localDecision, setLocalDecision] = useState<Decision>();
  const storageKey = "piste-finale-" + accountId;
  const stored = useSyncExternalStore(subscribe, () => storedDecision(storageKey), () => null);
  const uncertain = localDecision ?? parseDecision(stored);
  const busy = pending || refreshing;

  function remember(decision?: Decision) {
    setLocalDecision(decision);
    try {
      if (decision) window.sessionStorage.setItem(storageKey, JSON.stringify(decision));
      else window.sessionStorage.removeItem(storageKey);
      window.dispatchEvent(new Event(decisionChanged));
    } catch {
      // Le renvoi reste disponible dans ce panneau si le stockage est désactivé.
    }
  }

  async function send(decision: Decision) {
    if (busy) return false;
    remember(decision);
    setPending(true);
    setError(undefined);
    setReceipt(undefined);
    try {
      const { ok, result } = await sendGameCommand({ ...decision, confirmed: true });
      remember();
      if (!ok) {
        setError(result.error ?? "Impossible d’enregistrer cette action.");
        return false;
      }

      setReceipt(decision.action === "arrive" ? "Arrivée enregistrée" : "Édition clôturée");
      setConfirmClose(false);
      refresh(() => router.refresh());
      return true;
    } catch {
      setError("Confirmation indisponible. Renvoie la même action pour retrouver son résultat.");
      return false;
    } finally {
      setPending(false);
    }
  }

  async function validate(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const teamId = fields.get("team");
    if (typeof teamId === "string" && fields.get("oral") && await send({ action: "arrive", editionId, teamId })) form.reset();
  }

  return (
    <>
      {uncertain ? (
        <section className="game-card" aria-busy={busy}>
          <p>{uncertain.action === "arrive" ? "Arrivée à confirmer" : "Clôture à confirmer"}</p>
          <button className="game-button" disabled={busy} onClick={() => send(uncertain)}>Renvoyer la confirmation</button>
        </section>
      ) : open && (
        <>
          {canValidate && (
            <section className="game-card">
              <h2>Arrivées</h2>
              {candidates.length ? (
                <form className="game-form" method="post" onSubmit={validate} aria-busy={busy}>
                  <label>Équipe arrivée
                    <select name="team" required defaultValue="">
                      <option value="" disabled>Choisir une équipe prête</option>
                      {candidates.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
                    </select>
                  </label>
                  <label className="game-checkbox">
                    <input type="checkbox" name="oral" required /> La réponse orale est correcte
                  </label>
                  <button className="game-button" disabled={busy}>Valider l’arrivée</button>
                </form>
              ) : <p>Aucune équipe prête à valider son arrivée.</p>}
              <button className="game-link" disabled={busy} onClick={() => refresh(() => router.refresh())}>Actualiser les équipes</button>
            </section>
          )}
          <section className="game-card">
            <h2>Clôture</h2>
            {confirmClose ? (
              <>
                <p>La clôture publie le classement et arrête les nouvelles validations.</p>
                <div className="game-actions">
                  <button className="game-button" disabled={busy} onClick={() => send({ action: "close", editionId })}>Confirmer la clôture</button>
                  <button className="game-link" disabled={busy} onClick={() => setConfirmClose(false)}>Annuler</button>
                </div>
              </>
            ) : <button className="game-link" disabled={busy} onClick={() => setConfirmClose(true)}>Clôturer l’édition</button>}
          </section>
        </>
      )}
      {error && <p className="game-error" role="alert">{error}</p>}
      {receipt && <p role="status">{receipt}</p>}
    </>
  );
}
