import type { ReactNode } from "react";
import Link from "next/link";

export function GamePage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="game">
      <header className="game-header">
        <Link href="/">La Piste de la Hyène</Link>
      </header>
      <h1>{title}</h1>
      {children}
    </main>
  );
}
