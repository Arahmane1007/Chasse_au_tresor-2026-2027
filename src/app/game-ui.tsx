import type { ReactNode } from "react";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";

export function AppTopbar({ context, right }: { context?: string; right?: ReactNode }) {
  return (
    <header className="topbar">
      <Link href="/" className="brand">
        <span className="mark" aria-hidden="true">✦</span>
        <span>La Piste de la Hyène</span>
      </Link>
      {(context || right) && (
        <div className="topbar-meta">
          {context && <span>{context}</span>}
          {right}
        </div>
      )}
    </header>
  );
}

export function GamePage({
  title,
  eyebrow,
  subtitle,
  context = "ESP Dakar · Promotion 2026–2027",
  topbarRight,
  sticker,
  stickerAlt = "",
  badges,
  wide = false,
  children,
}: {
  title: string;
  eyebrow?: string;
  subtitle?: string;
  context?: string;
  topbarRight?: ReactNode;
  sticker?: StaticImageData;
  stickerAlt?: string;
  badges?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={wide ? "shell shell-wide" : "shell"}>
      <AppTopbar context={context} right={topbarRight} />
      <main className="board">
        <header className={sticker ? "hero" : "hero hero-no-art"}>
          <div className="hero-copy">
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            <h1>{title}</h1>
            {subtitle && <p className="hero-subtitle">{subtitle}</p>}
            {badges && <div className="hero-badges">{badges}</div>}
          </div>
          {sticker && (
            <div className="hero-art" aria-hidden={stickerAlt === "" ? true : undefined}>
              <Image
                className="hero-sticker"
                src={sticker}
                alt={stickerAlt}
                sizes="(max-width: 640px) 84px, 180px"
              />
            </div>
          )}
        </header>
        <div className="board-body">{children}</div>
      </main>
    </div>
  );
}

export function SplitPage({
  context = "ESP Dakar · Promotion 2026–2027",
  topbarRight,
  sticker,
  stickerAlt,
  coverEyebrow = "Chasse au trésor · DGI",
  coverTag = "Explore le campus. Résous les énigmes.",
  children,
}: {
  context?: string;
  topbarRight?: ReactNode;
  sticker: StaticImageData;
  stickerAlt: string;
  coverEyebrow?: string;
  coverTag?: string;
  children: ReactNode;
}) {
  return (
    <div className="shell">
      <AppTopbar context={context} right={topbarRight} />
      <main className="split-board">
        <aside className="cover-panel" aria-label="Chasse au trésor de l’ESP Dakar">
          <p className="eyebrow">{coverEyebrow}</p>
          <p className="cover-title">La Piste<br />de la <em>Hyène</em></p>
          <p className="cover-meta">ESP Dakar · Promotion 2026–2027</p>
          <div className="cover-orbit">
            <Image
              className="cover-mascot"
              src={sticker}
              alt={stickerAlt}
              sizes="(max-width: 820px) 64vw, 280px"
              preload
            />
          </div>
          <p className="cover-tag">{coverTag}</p>
        </aside>
        <div className="split-workspace">{children}</div>
      </main>
    </div>
  );
}
