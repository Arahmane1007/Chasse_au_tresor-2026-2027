"use client";

import { useState } from "react";

export function CopyInviteButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button type="button" className="game-button" onClick={copy}>
      {copied ? "Lien copié !" : "Copier le lien d’invitation"}
    </button>
  );
}
