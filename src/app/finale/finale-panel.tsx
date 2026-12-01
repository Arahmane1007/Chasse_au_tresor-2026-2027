"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition, type SubmitEvent } from "react";
import { sendGameCommand } from "../game-request";

type Decision = { action: "close"; editionId: string } | { action: "arrive"; editionId: string; teamId: string };
const decisionChanged = "piste-finale-decision";

function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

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
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string>();
  const [receipt, setReceipt] = useState<string>();
  const [localDecision, setLocalDecision] = useState<Decision>();
  const storageKey = "piste-finale-" + accountId;
  const stored = useSyncExternalStore(subscribe, () => storedDecision(storageKey), () => null);
  const uncertain = localDecision ?? parseDecision(stored);
  const busy = pending || refreshing;
  const needle = normalizeSearch(query);
  const filteredCandidates = needle
    ? candidates.filter((team) => normalizeSearch(team.name).includes(needle))
    : candidates;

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
      setQuery("");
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
    <div className="stack">
      {error && <p className="game-error" role="alert">{error}</p>}
      {receipt && <p className="game-status" role="status">{receipt}</p>}

      {uncertain ? (
        <section className="game-card card-highlight" aria-busy={busy}>
          <span className="pill pill-busy" style={{ marginBottom: "0.75rem" }}>
            <span className="pill-dot" aria-hidden="true" />
            Action en attente de confirmation
          </span>
          <p style={{ fontWeight: 700, marginBottom: "1rem" }}>
            {uncertain.action === "arrive" ? "Arrivée à confirmer" : "Clôture à confirmer"}
          </p>
          <button className="game-button" disabled={busy} onClick={() => send(uncertain)}>
            Renvoyer la confirmation
          </button>
        </section>
      ) : open && (
        <div className={canValidate ? "grid-2" : undefined}>
          {canValidate && (
            <section className="game-card card-highlight">
              <div className="section-head">
                <h2 style={{ margin: 0 }}>Arrivées</h2>
                <span className="pill pill-available">{candidates.length} prête{candidates.length > 1 ? "s" : ""}</span>
              </div>
              {candidates.length ? (
                <form className="game-form" method="post" onSubmit={validate} aria-busy={busy}>
                  <label>
                    Rechercher une équipe
                    <input
                      type="search"
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Filtrer par nom d’équipe…"
                    />
                  </label>
                  <label>
                    Équipe arrivée
                    <select name="team" required defaultValue="">
                      <option value="" disabled>
                        {filteredCandidates.length ? "Choisir une équipe prête" : "Aucune équipe trouvée"}
                      </option>
                      {filteredCandidates.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
                    </select>
                  </label>
                  <label className="game-checkbox">
                    <input type="checkbox" name="oral" required /> La réponse orale est correcte
                  </label>
                  <button className="game-button game-button-full" disabled={busy || filteredCandidates.length === 0}>
                    Valider l’arrivée
                  </button>
                </form>
              ) : (
                <p className="game-hint">Aucune équipe prête à valider son arrivée.</p>
              )}
              <button className="game-link" disabled={busy} onClick={() => refresh(() => router.refresh())}>
                Actualiser les équipes
              </button>
            </section>
          )}

          <section className="game-card">
            <h2>Clôture</h2>
            {confirmClose ? (
              <div className="stack">
                <p className="game-warning">
                  La clôture publie le classement et arrête les nouvelles validations.
                </p>
                <div className="game-actions">
                  <button className="game-button game-button-danger" disabled={busy} onClick={() => send({ action: "close", editionId })}>
                    Confirmer la clôture
                  </button>
                  <button className="game-button game-button-secondary" disabled={busy} onClick={() => setConfirmClose(false)}>
                    Annuler
                  </button>
                </div>
              </div>
            ) : (
              <div className="stack">
                <p className="game-hint" style={{ margin: 0 }}>
                  Tu peux clôturer l’édition dès qu’une arrivée est validée ou à la fin du temps imparti.
                </p>
                <button className="game-button game-button-secondary" disabled={busy} onClick={() => setConfirmClose(true)}>
                  Clôturer l’édition
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
