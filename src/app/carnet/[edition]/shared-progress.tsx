"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { Progress } from "@/server/progress/notebook";
import { CampusMap } from "../../campus-map";

const editionLabels = {
  preparation: "En préparation",
  in_progress: "En cours",
  closed: "Clôturée",
};

export function SharedProgress({ edition, initial, children }: { edition: string; initial: Progress; children?: ReactNode }) {
  const [progress, setProgress] = useState(initial);
  const router = useRouter();
  const firstPost = progress.posts.find((post) => post.id === progress.firstPostId);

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

  return (
    <>
      <p className="game-hint">{editionLabels[progress.editionStatus]}</p>
      <section className="game-card" aria-labelledby="carnet-titre">
        <h2 id="carnet-titre">Carnet partagé</h2>
        <dl className="game-counts">
          <div><dt>Énigmes résolues</dt><dd>{progress.clues.length}</dd></div>
          <div><dt>Défis validés</dt><dd>{progress.fragments.length}</dd></div>
        </dl>
        {progress.clues.length === 0 && progress.fragments.length === 0 && (
          <p>Les indices et les fragments collectés par ton équipe apparaîtront ici.</p>
        )}
        {progress.clues.length > 0 && (
          <><h3>Indices</h3><ul>{progress.clues.map((item) => <li key={item.id}><strong>{item.title}</strong> · {item.clue}</li>)}</ul></>
        )}
        {progress.fragments.length > 0 && (
          <><h3>Fragments</h3><ul>{progress.fragments.map((item) => <li key={item.id}><strong>{item.name}</strong> · {item.fragment}</li>)}</ul></>
        )}
      </section>
      {progress.finale !== "hidden" && (
        <section className="game-card" aria-live="polite">
          {progress.finale === "arrived" ? (
            <><h2>Arrivée validée</h2><p>Ton équipe a terminé la chasse.</p></>
          ) : progress.finale === "ready" ? (
            <><h2>Finale débloquée</h2><p>Assemble tes fragments et présente ta réponse au boss final.</p></>
          ) : (
            <><h2>Finale verrouillée</h2><p>Récupère les indices et les fragments requis pour accéder à la finale.</p></>
          )}
        </section>
      )}
      {progress.editionStatus === "closed" && (
        <p><Link href={"/classement/" + encodeURIComponent(edition)}>Voir le classement final</Link></p>
      )}
      {firstPost && (
        <section className="game-card">
          <h2>Premier défi attribué</h2>
          <p><strong>{firstPost.name}</strong>{firstPost.location && " · " + firstPost.location}</p>
          {firstPost.mapX !== null && <a href="#plan-campus">Voir le poste sur le plan</a>}
        </section>
      )}
      {progress.posts.length > 0 && (
        <section className="game-card" aria-labelledby="postes-titre">
          <h2 id="postes-titre">Postes de boss</h2>
          <ul className="game-posts">{progress.posts.map((post) => (
            <li key={post.id}>
              <strong>{post.name}</strong> · {post.completed ? "Validé" : post.status === "busy" ? "En défi" : "Disponible"}
              {post.location && <span> · {post.location}</span>}
              {post.currentChallenge && <p><strong>Ton défi en cours</strong><br />{post.currentChallenge}</p>}
            </li>
          ))}</ul>
          {progress.posts.some((post) => post.mapX !== null) && (
            <div id="plan-campus"><h3>Plan du campus</h3><CampusMap posts={progress.posts} /></div>
          )}
        </section>
      )}
      {progress.editionStatus !== "closed" && children}
    </>
  );
}
