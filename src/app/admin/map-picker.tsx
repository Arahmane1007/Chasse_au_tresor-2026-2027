"use client";

import Image from "next/image";
import { useState, type MouseEvent } from "react";
import campus from "../../../docs/references/Map ESP.jpeg";

export function PostMapCoords({
  defaultX,
  defaultY,
  targetLabel = "le poste",
}: {
  defaultX: number | null | undefined;
  defaultY: number | null | undefined;
  targetLabel?: string;
}) {
  const [x, setX] = useState<string>(defaultX !== null && defaultX !== undefined ? String(defaultX) : "");
  const [y, setY] = useState<string>(defaultY !== null && defaultY !== undefined ? String(defaultY) : "");

  const numericX = x !== "" && /^\d+$/.test(x) ? Math.min(100, Math.max(0, Number(x))) : null;
  const numericY = y !== "" && /^\d+$/.test(y) ? Math.min(100, Math.max(0, Number(y))) : null;
  const hasPin = numericX !== null && numericY !== null;

  function pick(event: MouseEvent<HTMLButtonElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nextX = Math.min(100, Math.max(0, Math.round(((event.clientX - rect.left) / rect.width) * 100)));
    const nextY = Math.min(100, Math.max(0, Math.round(((event.clientY - rect.top) / rect.height) * 100)));
    setX(String(nextX));
    setY(String(nextY));
  }

  return (
    <div className="map-picker">
      <div className="map-picker-row">
        <label>
          Position horizontale (%)
          <input
            type="number"
            name="mapX"
            min={0}
            max={100}
            value={x}
            onChange={(event) => setX(event.target.value)}
          />
        </label>
        <label>
          Position verticale (%)
          <input
            type="number"
            name="mapY"
            min={0}
            max={100}
            value={y}
            onChange={(event) => setY(event.target.value)}
          />
        </label>
      </div>
      <p className="game-hint" style={{ marginBottom: "0.45rem" }}>
        Clique directement sur le plan ci-dessous ou saisis les coordonnées entre 0 et 100.
      </p>
      <button
        type="button"
        className="map-picker-canvas"
        onClick={pick}
        aria-label={`Cliquer sur le plan pour positionner ${targetLabel}`}
      >
        <Image src={campus} alt="Plan de positionnement du campus" sizes="(max-width: 720px) 90vw, 420px" />
        {hasPin && (
          <span
            className="campus-map-point"
            data-highlight="true"
            aria-hidden="true"
            style={{ left: numericX + "%", top: numericY + "%" }}
          >
            ✦
          </span>
        )}
      </button>
      {hasPin && (
        <button
          type="button"
          className="game-link"
          style={{ minHeight: "34px", fontSize: "0.86rem" }}
          onClick={() => {
            setX("");
            setY("");
          }}
        >
          Effacer le repère
        </button>
      )}
    </div>
  );
}
