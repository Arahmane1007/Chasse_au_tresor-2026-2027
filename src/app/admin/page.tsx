import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/server/access/sessions";
import { listStaff } from "@/server/access/staff-invitations";
import { getAdminOverview } from "@/server/edition/admin";
import { isId } from "@/server/progress/edition";
import { hyeneReseau, hyeneTerminal, puceTresor } from "@/app/stickers";
import { AppTopbar } from "../game-ui";
import { logoutAction } from "../jeu-actions";
import { BossTab, EditionTab, NewEdition, PilotageTab, TeamsTab } from "./sections";
import styles from "./admin.module.css";

const tabs = [
  { id: "edition", label: "Édition", subtitle: "Configure les énigmes, les repères du campus, les QR et la finale.", sticker: hyeneTerminal },
  { id: "equipes", label: "Équipes", subtitle: "Attribue les premiers défis et gère la récupération des accès chefs.", sticker: puceTresor },
  { id: "boss", label: "Boss", subtitle: "Invite les boss, suis l’activation des comptes et les affectations.", sticker: hyeneReseau },
  { id: "pilotage", label: "Pilotage", subtitle: "Contrôle la préparation, la disponibilité des postes et le classement.", sticker: puceTresor },
] as const;

const editionStatusMeta = {
  preparation: { label: "En préparation", tone: "pill-gold" },
  in_progress: { label: "En cours", tone: "pill-available" },
  closed: { label: "Clôturée", tone: "pill-neutral" },
} as const;

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  const session = await getSession();
  if (session?.role !== "admin") redirect("/depart");

  const params = await searchParams;
  const activeTab = tabs.find(({ id }) => id === params.tab) ?? tabs[0];
  const tab = activeTab.id;
  const overview = await getAdminOverview(isId(params.edition) ? params.edition.toLowerCase() : undefined);
  const { edition, editions } = overview;
  const editionId = edition?.id;
  const needsStaff = tab === "boss" || (edition?.status === "preparation" && (tab === "edition" || tab === "pilotage"));
  const staff = needsStaff ? await listStaff() : [];

  return (
    <div className="shell shell-wide">
      <AppTopbar
        context="Espace admin"
        right={
          <>
            <Link className="topbar-link" href="/finale">Finale</Link>
            <form action={logoutAction}><button className="topbar-button">Se déconnecter</button></form>
          </>
        }
      />

      <main className={styles.board}>
        <aside className={styles.sidebar}>
          <p className={styles.sidebarTitle}>Administration</p>
          <nav aria-label="Espace organisateur" className={styles.tabs}>
            {tabs.map(({ id, label }) => (
              <Link
                key={id}
                href={{ pathname: "/admin", query: { edition: editionId, tab: id } }}
                aria-current={tab === id ? "page" : undefined}
              >
                {label}
              </Link>
            ))}
          </nav>
        </aside>

        <div className={styles.dashboard}>
          <header className={styles.hero}>
            <div>
              <p className="eyebrow">ESP Dakar · {activeTab.label}</p>
              <h1>Organisation de la chasse</h1>
              <p className={styles.heroSubtitle}>{activeTab.subtitle}</p>
            </div>
            <Image
              className={styles.heroSticker}
              src={activeTab.sticker}
              alt=""
              aria-hidden="true"
              sizes="(max-width: 640px) 76px, 145px"
            />
          </header>

          {edition && (
            <div className={styles.editionBar}>
              <form action="/admin" className={styles.editionPicker}>
                <input name="tab" type="hidden" value={tab} />
                <label htmlFor="admin-edition">Édition sélectionnée</label>
                <select id="admin-edition" name="edition" key={edition.id} defaultValue={edition.id}>
                  {editions.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
                </select>
                <button className="game-button" style={{ minHeight: "40px", paddingBlock: "0.4rem" }}>Afficher</button>
              </form>
              <span className={`pill ${editionStatusMeta[edition.status].tone}`}>
                <span className="pill-dot" aria-hidden="true" />
                {editionStatusMeta[edition.status].label}
              </span>
            </div>
          )}

          <div className={styles.workspace}>
            {tab === "edition" && <NewEdition key={`new-${editionId ?? "none"}`} />}
            {edition && tab === "edition" && <EditionTab key={`edition-${edition.id}`} edition={edition} overview={overview} staff={staff} />}
            {edition && tab === "equipes" && <TeamsTab key={`equipes-${edition.id}`} edition={edition} overview={overview} />}
            {tab === "boss" && <BossTab key={`boss-${editionId ?? "none"}`} edition={edition} posts={overview.posts} staff={staff} />}
            {edition && tab === "pilotage" && (
              <PilotageTab key={`pilotage-${edition.id}`} edition={edition} overview={overview} staff={staff} accountId={session.accountId} />
            )}
            {!edition && tab !== "boss" && (
              <section className={styles.section}>
                <p style={{ margin: 0 }}>
                  Aucune édition. {tab === "edition"
                    ? "Ouvre « Nouvelle édition » pour préparer la chasse."
                    : <Link className="game-link" href="/admin?tab=edition">Créer une édition</Link>}
                </p>
              </section>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
