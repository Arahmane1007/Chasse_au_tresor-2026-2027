import { headers } from "next/headers";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { appOrigin } from "@/server/access/origin";
import { getSession } from "@/server/access/sessions";
import { getAdminOverview } from "@/server/edition/admin";
import { isId } from "@/server/progress/edition";
import { AppTopbar } from "../../../game-ui";
import { PrintButton } from "./print-button";
import styles from "./qr.module.css";

const qrSize = 288;

export default async function AdminQrSheet({ params }: PageProps<"/admin/[edition]/qr">) {
  const session = await getSession();
  if (session?.role !== "admin") redirect("/depart");

  const { edition: editionParam } = await params;
  if (!isId(editionParam)) notFound();
  const editionId = editionParam.toLowerCase();
  const { edition, riddles } = await getAdminOverview(editionId);
  if (edition?.id !== editionId) notFound();

  const origin = appOrigin(await headers());
  const start = new URL("/depart", origin);
  start.searchParams.set("edition", edition.slug);
  const entries = [
    { id: "depart", title: "Départ", alt: "QR de départ", hideout: null, url: start.href },
    ...riddles.map((riddle) => ({
      id: riddle.id,
      title: riddle.title,
      alt: `QR de l’énigme ${riddle.title}`,
      hideout: riddle.hideout,
      url: new URL(`/enigmes/${riddle.id}`, origin).href,
    })),
  ];
  const images = await Promise.all(entries.map(({ url }) => QRCode.toDataURL(url, { width: qrSize, margin: 4 })));

  return (
    <div className={`shell ${styles.wrapper}`}>
      <div className={styles.screenTopbar}>
        <AppTopbar context="Planche QR imprimable" />
      </div>
      <main className={`board ${styles.sheet}`}>
        <header className={styles.sheetHero}>
          <div>
            <p className="eyebrow">Impression campus · A4</p>
            <h1>QR de la chasse</h1>
            <p className={styles.edition}>{edition.title}</p>
          </div>
          <div className={styles.controls}>
            <Link className="game-button game-button-secondary" href={{ pathname: "/admin", query: { edition: edition.id, tab: "edition" } }}>
              Retour à l’édition
            </Link>
            <PrintButton />
          </div>
        </header>

        <div className={styles.sheetBody}>
          <ul className={styles.entries}>
            {entries.map(({ id, title, alt, hideout, url }, index) => (
              <li key={id}>
                <figure>
                  <figcaption>
                    <h2>{title}</h2>
                    {hideout && <p>{hideout}</p>}
                  </figcaption>
                  <Image alt={alt} src={images[index]} width={qrSize} height={qrSize} unoptimized loading="eager" />
                  <a className={styles.destination} href={url}>{url}</a>
                </figure>
              </li>
            ))}
          </ul>
        </div>
      </main>
    </div>
  );
}
