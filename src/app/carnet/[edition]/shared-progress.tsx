"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { Progress } from "@/server/progress/notebook";
import { boussoleReseau as boussole, hyeneReseau, hyeneVictoire } from "@/app/stickers";
import { CampusMap } from "../../campus-map";

const editionMeta = {
  preparation: { label: "En préparation", tone: "pill-gold" },
  in_progress: { label: "En cours", tone: "pill-available" },
  closed: { label: "Clôturée", tone: "pill-neutral" },
} as const;

type PostFilter = "all" | "available" | "busy" | "done";

export function SharedProgress({ edition, initial, children }: { edition: string; initial: Progress; children?: ReactNode }) {
  const [progress, setProgress] = useState(initial);
  const [filter, setFilter] = useState<PostFilter>("all");
  const router = useRouter();
  const firstPost = progress.posts.find((post) => post.id === progress.firstPostId);
  const activeChallengePost = progress.posts.find((post) => post.currentChallenge);

  useEffect(() => {
    if (initial.editionStatus === "closed") return;
    let timer: number | undefined;
    let request: AbortController | undefined;
    let stopped = false;

    async function refresh() {
      window.clearTimeout(timer);
      if (document.hidden || request || stopped) return;
      const controller = new AbortController();
      request = controller;
      const deadline = window.setTimeout(() => controller.abort(), 8_000);
      try {
        const response = await fetch("/api/jeu?edition=" + encodeURIComponent(edition), {
          cache: "no-store", signal: controller.signal,
        });
        if ([401, 403, 404].includes(response.status)) {
          stopped = true;
          router.replace("/depart");
          return;
        }
        if (response.ok) {
          const next: Progress = await response.json();
          if (controller.signal.aborted) return;
          stopped = next.editionStatus === "closed";
          setProgress(next);
        }
      } catch {
        // Garder le dernier carnet confirmé pendant une coupure.
      } finally {
        window.clearTimeout(deadline);
        request = undefined;
        if (!document.hidden && !stopped) timer = window.setTimeout(refresh, 5_000);
      }
    }

    timer = window.setTimeout(refresh, 5_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => {
      stopped = true;
      request?.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [edition, initial.editionStatus, router]);

  const statusInfo = editionMeta[progress.editionStatus];
  const riddlesMax = Math.max(progress.totalRiddles ?? 0, progress.clues.length);
  const postsMax = Math.max(progress.totalPosts ?? 0, progress.posts.length, progress.fragments.length);
  const mapIndexByPost = new Map(
    progress.posts
      .filter((post) => post.mapX !== null && post.mapY !== null)
      .map((post, index) => [post.id, index + 1]),
  );
  const visiblePosts = progress.posts.filter((post) => {
    if (filter === "done") return post.completed;
    if (filter === "busy") return !post.completed && post.status === "busy";
    if (filter === "available") return !post.completed && post.status === "available";
    return true;
  });

  return (
    <>
      <div className="section-head" style={{ marginBottom: "-0.25rem" }}>
        <span className={`pill ${statusInfo.tone}`}>
          <span className="pill-dot" aria-hidden="true" />
          {statusInfo.label}
        </span>
        {progress.editionStatus === "closed" && (
          <Link className="game-button" href={"/classement/" + encodeURIComponent(edition)}>
            Voir le classement final
          </Link>
        )}
      </div>

      {/* Écran 06 : Défi de boss en cours */}
      {activeChallengePost && (
        <section className="challenge-banner" aria-live="polite">
          <div className="challenge-art" aria-hidden="true">
            <Image src={hyeneReseau} alt="" sizes="140px" />
          </div>
          <div className="challenge-body">
            <span className="pill pill-busy" style={{ width: "fit-content" }}>
              <span className="pill-dot" aria-hidden="true" />
              Ton défi en cours
            </span>
            <h2>Actuellement en défi · {activeChallengePost.name}</h2>
            <p className="post-location">
              {activeChallengePost.bossName && <>Boss : <strong>{activeChallengePost.bossName}</strong></>}
              {activeChallengePost.bossName && activeChallengePost.location && " · "}
              {activeChallengePost.location}
            </p>
            <p className="challenge-instruction">{activeChallengePost.currentChallenge}</p>
          </div>
        </section>
      )}

      {/* Écran 02 : Premier défi attribué */}
      {firstPost && (
        <section className="game-card card-highlight">
          <div className="section-head">
            <h2 style={{ margin: 0 }}>Premier défi attribué</h2>
            <span className={`pill ${firstPost.completed ? "pill-done" : firstPost.status === "busy" ? "pill-busy" : "pill-available"}`}>
              <span className="pill-dot" aria-hidden="true" />
              {firstPost.completed ? "Validé" : firstPost.status === "busy" ? "En défi" : "Disponible"}
            </span>
          </div>
          <p style={{ marginBottom: "0.85rem" }}>
            <strong>{firstPost.name}</strong>
            {firstPost.location && <span> · {firstPost.location}</span>}
          </p>
          {firstPost.mapX !== null && (
            <a className="game-button game-button-secondary" href="#plan-campus">
              Voir le poste sur le plan
            </a>
          )}
        </section>
      )}

      {/* Écran 07 : État de la finale */}
      {progress.finale !== "hidden" && (
        <section
          className={progress.finale === "locked" ? "finale-banner finale-banner-locked" : "finale-banner"}
          aria-live="polite"
        >
          <div>
            {progress.finale === "arrived" ? (
              <>
                <p className="eyebrow">Chasse terminée</p>
                <h2>Arrivée validée</h2>
                <p style={{ marginBottom: 0 }}>Ton équipe a terminé la chasse. Patiente jusqu’à la clôture pour découvrir le classement final.</p>
              </>
            ) : progress.finale === "ready" ? (
              <>
                <p className="eyebrow">Dernière étape</p>
                <h2>Finale débloquée</h2>
                <p style={{ marginBottom: 0 }}>Assemble tes fragments de phrase et utilise tes indices de lieu pour rejoindre le boss final.</p>
              </>
            ) : (
              <>
                <p className="eyebrow">Objectif final</p>
                <h2>Finale verrouillée</h2>
                <p style={{ marginBottom: 0 }}>Récupère les indices de lieu (QR codes) et les fragments de phrase (défis de boss) requis pour accéder à la finale.</p>
              </>
            )}
          </div>
          {progress.finale !== "locked" && (
            <Image src={hyeneVictoire} alt="" aria-hidden="true" sizes="145px" />
          )}
        </section>
      )}

      {/* Écran 02 + 05 : Compteurs de progression et Carnet partagé */}
      <section className="game-card" aria-labelledby="carnet-titre">
        <div className="section-head">
          <h2 id="carnet-titre" style={{ margin: 0 }}>Carnet partagé</h2>
          <span className="pill pill-neutral">Synchronisé entre coéquipiers</span>
        </div>

        <dl className="progress-grid">
          <div className="counter-card">
            <dt>Énigmes QR résolues</dt>
            <dd>
              <span>{progress.clues.length}</span>
              {riddlesMax > 0 && <span className="counter-total">/ {riddlesMax}</span>}
            </dd>
            {riddlesMax > 0 && (
              <progress className="counter-bar" max={riddlesMax} value={progress.clues.length}>
                {progress.clues.length} sur {riddlesMax}
              </progress>
            )}
          </div>
          <div className="counter-card">
            <dt>Défis de boss validés</dt>
            <dd>
              <span>{progress.fragments.length}</span>
              {postsMax > 0 && <span className="counter-total">/ {postsMax}</span>}
            </dd>
            {postsMax > 0 && (
              <progress className="counter-bar" max={postsMax} value={progress.fragments.length}>
                {progress.fragments.length} sur {postsMax}
              </progress>
            )}
          </div>
        </dl>

        {progress.clues.length === 0 && progress.fragments.length === 0 ? (
          <p className="callout">
            Les <strong>indices de lieu</strong> (obtenus via les QR codes) et les <strong>fragments de phrase</strong> (gagnés face aux boss) apparaîtront ici dès votre première découverte.
          </p>
        ) : (
          <div className="notebook-grid">
            <div className="notebook-column">
              <h3>
                <span>Indices de lieu</span>
                <span className="pill pill-gold">{progress.clues.length}</span>
              </h3>
              {progress.clues.length > 0 ? (
                <ul className="clue-list">
                  {progress.clues.map((item) => (
                    <li className="clue-item" key={item.id}>
                      <strong>{item.title}</strong>
                      <span>{item.clue}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="game-hint" style={{ margin: 0 }}>Scanne les QR cachés sur le campus pour révéler les indices de lieu.</p>
              )}
            </div>

            <div className="notebook-column">
              <h3>
                <span>Fragments de phrase</span>
                <span className="pill pill-available">{progress.fragments.length}</span>
              </h3>
              {progress.fragments.length > 0 ? (
                <ul className="fragment-list">
                  {progress.fragments.map((item) => (
                    <li className="fragment-item" key={item.id}>
                      <strong>{item.name}</strong>
                      <span className="fragment-word">{item.fragment}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="game-hint" style={{ margin: 0 }}>Remporte les défis de boss pour obtenir les fragments de la phrase finale.</p>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Écran 03 : Plan du campus et Postes de boss */}
      {(progress.posts.length > 0 || progress.qrPins.length > 0) && (
        <section className="game-card" id="plan-campus" aria-labelledby="postes-titre">
          <div className="section-head">
            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
              <Image src={boussole} alt="" aria-hidden="true" width={46} height={46} style={{ objectFit: "contain" }} />
              <div>
                <h2 id="postes-titre" style={{ margin: 0 }}>{progress.qrPins.length > 0 ? "Plan du campus et postes" : "Postes de boss"}</h2>
                <p className="game-hint" style={{ margin: 0 }}>{progress.qrPins.length > 0 ? "Repère les boss (cercles) et les zones de QR codes (carrés Q) sur le plan." : "Repère les boss et vérifie leur disponibilité en direct."}</p>
              </div>
            </div>
          </div>

          {progress.posts.length > 0 && (
          <div className="filter-row" role="group" aria-label="Filtrer les boss">
            {([
              ["all", "Tous les boss"],
              ["available", "Disponibles"],
              ["busy", "En défi"],
              ["done", "Validés"],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className="filter-btn"
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>

          )}

          <div className={progress.posts.length > 0 && (progress.posts.some((post) => post.mapX !== null) || progress.qrPins.length > 0) ? "map-layout" : undefined}>
            {(progress.posts.some((post) => post.mapX !== null) || progress.qrPins.length > 0) && (
              <div>
                <h3 style={{ marginBottom: "0.6rem" }}>Plan du campus</h3>
                <CampusMap posts={progress.posts} riddles={progress.qrPins} highlightId={progress.firstPostId} />
              </div>
            )}

            <div>
              {progress.posts.length === 0 ? null : visiblePosts.length > 0 ? (
                <ul className="game-posts">
                  {visiblePosts.map((post) => {
                    const num = mapIndexByPost.get(post.id);
                    const stateLabel = post.completed ? "Validé" : post.status === "busy" ? "En défi" : "Disponible";
                    const tone = post.completed ? "pill-done" : post.status === "busy" ? "pill-busy" : "pill-available";
                    return (
                      <li className="post-card" key={post.id}>
                        <div className="post-card-top">
                          <span className="post-card-title">
                            {num !== undefined && <span className="post-num" aria-hidden="true">{num}</span>}
                            <strong>{post.name}</strong>
                          </span>
                          <span className={`pill ${tone}`}>
                            <span className="pill-dot" aria-hidden="true" />
                            {stateLabel}
                          </span>
                        </div>
                        {post.location && <p className="post-location">{post.location}</p>}
                        {post.id === progress.firstPostId && <span className="pill pill-gold" style={{ width: "fit-content" }}>Premier défi</span>}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="game-hint">Aucun poste ne correspond à ce filtre.</p>
              )}
            </div>
          </div>
        </section>
      )}

      {progress.editionStatus !== "closed" && children}
    </>
  );
}
