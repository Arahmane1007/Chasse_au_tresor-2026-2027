"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type SubmitEvent } from "react";
import type { getBossDashboard, Outcome } from "@/server/progress/boss";
import { sendGameCommand } from "../game-request";

type Post = NonNullable<Awaited<ReturnType<typeof getBossDashboard>>>;
type Command = { action: "start"; postId: string; teamId: string; attemptId: string }
  | { action: "finish"; attemptId: string; outcome: Outcome };

function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function newAttemptId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();

  // Le Wi-Fi local de démonstration peut servir le jeu en HTTP.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

export function BossPanel({ post }: { post: Post }) {
  const [attempt, setAttempt] = useState(post.attempt);
  const [completed, setCompleted] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [receipt, setReceipt] = useState<string>();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const [uncertain, setUncertain] = useState<Command>();
  const [refreshing, refresh] = useTransition();
  const router = useRouter();
  const choices = post.choices.filter((team) => !completed.includes(team.id));
  const needle = normalizeSearch(query);
  const filteredChoices = needle
    ? choices.filter((team) => normalizeSearch(team.name).includes(needle))
    : choices;

  async function send(command: Command) {
    if (pending || refreshing) return;
    setPending(true);
    setError(undefined);
    setReceipt(undefined);
    try {
      const { ok, result } = await sendGameCommand(command);
      setUncertain(undefined);
      if (!ok) {
        setError(result.error ?? "Impossible d’enregistrer cette action.");
        return;
      }

      if (command.action === "start" && result.attempt) {
        setAttempt(result.attempt);
        setQuery("");
        return;
      }

      if (result.outcome === "succeeded") {
        setReceipt("Fragment attribué · " + result.fragment);
        const teamId = command.action === "start" ? command.teamId : attempt?.teamId;
        if (teamId) setCompleted((items) => [...items, teamId]);
      } else {
        setReceipt("Défi terminé. Le poste est disponible.");
      }
      setAttempt(null);
    } catch {
      setUncertain(command);
      setError(command.action === "finish"
        ? "Validation à confirmer. Renvoie la même décision."
        : "Lancement à confirmer. Renvoie la même demande.");
    } finally {
      setPending(false);
    }
  }

  function launch(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const teamId = new FormData(event.currentTarget).get("team");
    if (typeof teamId === "string" && teamId) {
      void send({ action: "start", postId: post.postId, teamId, attemptId: newAttemptId() });
    }
  }

  return (
    <div className="grid-2" aria-busy={pending || refreshing}>
      <section className="game-card card-highlight">
        <div className="section-head">
          <h2 style={{ margin: 0 }}>{post.name}</h2>
          <span className={`pill ${attempt ? "pill-busy" : "pill-available"}`}>
            <span className="pill-dot" aria-hidden="true" />
            {attempt ? "En défi" : "Disponible"}
          </span>
        </div>

        <div className="callout" style={{ marginTop: 0, marginBottom: "1rem" }}>
          <strong>Consigne du défi</strong>
          <p style={{ margin: "0.25rem 0 0" }}>{post.challenge}</p>
        </div>

        {error && <p className="game-error" role="alert" style={{ marginBottom: "1rem" }}>{error}</p>}
        {receipt && <p className="game-status" role="status" style={{ marginBottom: "1rem" }}>{receipt}</p>}

        {attempt ? (
          <div className="stack">
            <div className="info-tile">
              <span>Défi en cours</span>
              <strong>{attempt.teamName}</strong>
            </div>
            <div className="game-actions">
              <button
                className="game-button"
                disabled={pending || refreshing || (uncertain?.action === "finish" && uncertain.outcome !== "succeeded")}
                onClick={() => send({ action: "finish", attemptId: attempt.id, outcome: "succeeded" })}
              >
                Valider le défi
              </button>
              <button
                className="game-button game-button-secondary"
                disabled={pending || refreshing || (uncertain?.action === "finish" && uncertain.outcome !== "ended")}
                onClick={() => send({ action: "finish", attemptId: attempt.id, outcome: "ended" })}
              >
                Terminer sans valider
              </button>
            </div>
          </div>
        ) : uncertain?.action === "start" ? (
          <button className="game-button" disabled={pending} onClick={() => send(uncertain)}>
            Confirmer le lancement
          </button>
        ) : choices.length ? (
          <form className="game-form" method="post" onSubmit={launch}>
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
              <select name="team" defaultValue="" required>
                <option value="" disabled>
                  {filteredChoices.length ? "Choisir son nom" : "Aucune équipe trouvée"}
                </option>
                {filteredChoices.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
              </select>
            </label>
            <button className="game-button game-button-full" disabled={pending || refreshing || filteredChoices.length === 0}>
              Lancer le défi
            </button>
          </form>
        ) : (
          <p className="game-hint">Aucune équipe ne peut encore lancer ce défi.</p>
        )}
      </section>

      <section className="game-card card-sand">
        <h2>Pilotage du poste</h2>
        <p className="game-hint">
          Ton poste passe automatiquement à « En défi » dès le lancement et redevient disponible à la validation ou à l’arrêt de la tentative.
        </p>
        <div className="info-tile" style={{ marginBottom: "1rem" }}>
          <span>Équipes éligibles restantes</span>
          <strong>{choices.length}</strong>
        </div>
        <button
          className="game-button game-button-secondary"
          disabled={pending || refreshing || Boolean(uncertain)}
          onClick={() => refresh(() => router.refresh())}
        >
          Actualiser les équipes
        </button>
      </section>
    </div>
  );
}
