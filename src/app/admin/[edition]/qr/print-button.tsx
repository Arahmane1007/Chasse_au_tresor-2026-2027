"use client";

export function PrintButton() {
  return <button type="button" className="game-button" onClick={() => window.print()}>Imprimer les QR</button>;
}
