"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type SubmitEvent } from "react";
import { hyeneSignal, hyeneVictoire } from "@/app/stickers";
import { sendGameCommand } from "../../game-request";

const FINAL_FRAME = 17;
const OPENING_FRAME_MS = [250, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50, 50];

function ChestReward({
  clue,
  animateInitially,
  notebookPath,
}: {
  clue: string;
  animateInitially: boolean;
  notebookPath: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const atlasRef = useRef<HTMLImageElement | null>(null);
  const rafRef = useRef(0);
  const runRef = useRef(0);
  const [opening, setOpening] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [atlasReady, setAtlasReady] = useState(false);

  const drawFrame = useCallback((index: number) => {
    const canvas = canvasRef.current;
    const atlas = atlasRef.current;
    if (!canvas || !atlas || !atlas.naturalWidth) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const x = (index % 5) * canvas.width;
    const y = Math.floor(index / 5) * canvas.height;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(atlas, x, y, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
  }, []);

  const stopAnimation = useCallback(() => {
    runRef.current += 1;
    cancelAnimationFrame(rafRef.current);
    setOpening(false);
    drawFrame(FINAL_FRAME);
  }, [drawFrame]);

  const playOpening = useCallback(() => {
    stopAnimation();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      drawFrame(FINAL_FRAME);
      return;
    }
    const run = runRef.current;
    setOpening(true);
    const closing = Array.from({ length: FINAL_FRAME }, (_, index) => [FINAL_FRAME - index, 24] as const);
    const openingSeq = OPENING_FRAME_MS.map((ms, index) => [index, ms] as const);
    const frames = [...closing, ...openingSeq];
    let frameIndex = 0;
    let frameEnd = frames[0][1];
    let started: number | undefined;

    const advance = (time: number) => {
      if (run !== runRef.current) return;
      started ??= time;
      const elapsed = time - started;
      while (frameIndex < frames.length && elapsed >= frameEnd) {
        frameIndex += 1;
        frameEnd += frames[frameIndex]?.[1] ?? 0;
      }
      if (frameIndex >= frames.length) {
        setOpening(false);
        drawFrame(FINAL_FRAME);
        return;
      }
      drawFrame(frames[frameIndex][0]);
      rafRef.current = requestAnimationFrame(advance);
    };

    drawFrame(FINAL_FRAME);
    rafRef.current = requestAnimationFrame(advance);
  }, [drawFrame, stopAnimation]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotion = () => {
      setReducedMotion(media.matches);
      if (media.matches) stopAnimation();
    };
    syncMotion();
    media.addEventListener("change", syncMotion);

    const img = new window.Image();
    img.src = "/media/coffre-atlas.webp";
    atlasRef.current = img;
    let cancelled = false;
    img.decode().then(() => {
      if (cancelled) return;
      setAtlasReady(true);
      if (animateInitially && !media.matches) playOpening();
      else drawFrame(FINAL_FRAME);
    }, () => {
      if (!cancelled) setAtlasReady(false);
    });

    return () => {
      cancelled = true;
      media.removeEventListener("change", syncMotion);
      cancelAnimationFrame(rafRef.current);
    };
  }, [animateInitially, drawFrame, playOpening, stopAnimation]);

  return (
    <section className="reward-card" role="status">
      <canvas
        ref={canvasRef}
        className="reward-chest"
        width={252}
        height={166}
        hidden={!atlasReady}
        aria-hidden="true"
      />
      {opening && <p className="reward-opening">Ouverture du coffre…</p>}
      <div className="reward-body" aria-busy={opening}>
        <h2>Indice obtenu</h2>
        <p>{animateInitially ? "Ton indice a été ajouté au carnet d’équipe." : "Ton équipe peut retrouver cet indice dans son carnet."}</p>
        <p className="reward-clue">{clue}</p>
        <div className="reward-actions">
          <Link className="game-button game-button-full" href={notebookPath}>Retour au carnet</Link>
          {atlasReady && !reducedMotion && (
            <button type="button" className="game-link" onClick={playOpening}>
              Revoir l’ouverture du coffre
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

export function RiddleStage({
  riddleId,
  title,
  prompt,
  editionStatus,
  initialClue,
  notebookPath,
}: {
  riddleId: string;
  title: string;
  prompt: string;
  editionStatus: "preparation" | "in_progress" | "closed";
  initialClue?: string;
  notebookPath: string;
}) {
  const [clue, setClue] = useState<string | undefined>(initialClue);
  const [justSolved, setJustSolved] = useState(false);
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
      if (ok) {
        setJustSolved(true);
        setClue(result.clue);
      } else {
        setError(result.error ?? "Impossible de vérifier la réponse.");
      }
    } catch {
      setError("Réponse à confirmer. Réessaie dès que tu es connecté.");
    } finally {
      setPending(false);
    }
  }

  const solved = clue !== undefined;

  return (
    <main className="riddle-stage" aria-label="Énigme QR">
      <aside className="riddle-art" aria-hidden="true">
        <div className="radar">
          <span className="radar-spark radar-spark-1">✧</span>
          <span className="radar-spark radar-spark-2">✦</span>
          <Image
            className="radar-mascot"
            src={solved ? hyeneVictoire : hyeneSignal}
            alt=""
            sizes="(max-width: 820px) 145px, 280px"
            preload
          />
        </div>
      </aside>

      <div className="riddle-workspace">
        {solved ? (
          <>
            <p className="signal-pill">
              <span className="signal-dot" aria-hidden="true" />
              Énigme résolue
            </p>
            <h1>{title}</h1>
            <ChestReward clue={clue} animateInitially={justSolved} notebookPath={notebookPath} />
          </>
        ) : editionStatus === "in_progress" ? (
          <>
            <p className="signal-pill">
              <span className="signal-dot" aria-hidden="true" />
              Énigme QR · Signal détecté
            </p>
            <h1>{title}</h1>
            <p className="riddle-question">{prompt}</p>
            <form className="riddle-form" method="post" onSubmit={submit} aria-busy={pending}>
              <label>
                Ta réponse
                <input name="answer" maxLength={256} autoComplete="off" placeholder="Saisis ta réponse" required />
              </label>
              {error && <p className="riddle-error" role="alert">{error}</p>}
              <button className="riddle-submit" disabled={pending}>
                {pending ? "Vérification…" : "Vérifier ma réponse"}
              </button>
            </form>
            <Link className="riddle-back" href={notebookPath}>Retour au carnet</Link>
          </>
        ) : (
          <>
            <p className="signal-pill">
              <span className="signal-dot" aria-hidden="true" />
              {editionStatus === "preparation" ? "Chasse en attente" : "Édition clôturée"}
            </p>
            <h1>{title}</h1>
            <p className="riddle-copy">
              {editionStatus === "preparation"
                ? "Cette énigme s’ouvrira au lancement."
                : "Cette édition est clôturée."}
            </p>
            <Link className="riddle-back" href={notebookPath}>Retour au carnet</Link>
          </>
        )}
      </div>
    </main>
  );
}
