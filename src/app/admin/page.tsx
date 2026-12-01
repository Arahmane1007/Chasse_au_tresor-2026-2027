import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/server/access/sessions";
import { listStaff } from "@/server/access/staff-invitations";
import { getAdminOverview } from "@/server/edition/admin";
import { isId } from "@/server/progress/edition";
import { logoutAction } from "../jeu-actions";
import { BossTab, EditionTab, NewEdition, PilotageTab, TeamsTab } from "./sections";
import styles from "./admin.module.css";

const tabs = [
  { id: "edition", label: "Édition" },
  { id: "equipes", label: "Équipes" },
  { id: "boss", label: "Boss" },
  { id: "pilotage", label: "Pilotage" },
] as const;

const editionStatus: Record<string, string> = {
  preparation: "En préparation",
  in_progress: "En cours",
  closed: "Clôturée",
};

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  const session = await getSession();
  if (session?.role !== "admin") redirect("/depart");

  const params = await searchParams;
  const tab = tabs.find(({ id }) => id === params.tab)?.id ?? "edition";
  const overview = await getAdminOverview(isId(params.edition) ? params.edition.toLowerCase() : undefined);
  const { edition, editions } = overview;
  const editionId = edition?.id;
  const needsStaff = tab === "boss" || (edition?.status === "preparation" && (tab === "edition" || tab === "pilotage"));
  const staff = needsStaff ? await listStaff() : [];

  return (
    <main className={`game ${styles.admin}`}>
      <header className={`game-header ${styles.header}`}>
        <Link href="/">La Piste de la Hyène</Link>
        <form action={logoutAction}><button className="game-link">Se déconnecter</button></form>
      </header>

      <h1>Organisation de la chasse</h1>
      {edition && (
        <div className={styles.editionBar}>
          <form action="/admin" className={styles.editionPicker}>
            <input name="tab" type="hidden" value={tab} />
            <label htmlFor="admin-edition">Édition sélectionnée</label>
            <select id="admin-edition" name="edition" key={edition.id} defaultValue={edition.id}>
              {editions.map(({ id, title }) => <option key={id} value={id}>{title}</option>)}
            </select>
            <button className="game-button">Afficher</button>
          </form>
          <span className={styles.status}>{editionStatus[edition.status]}</span>
        </div>
      )}

      <nav aria-label="Espace organisateur" className={styles.tabs}>
        {tabs.map(({ id, label }) => (
          <Link key={id} href={{ pathname: "/admin", query: { edition: editionId, tab: id } }}
            aria-current={tab === id ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </nav>

      {tab === "edition" && <NewEdition key={editionId} />}
      {edition && tab === "edition" && <EditionTab key={edition.id} edition={edition} overview={overview} staff={staff} />}
      {edition && tab === "equipes" && <TeamsTab key={edition.id} edition={edition} overview={overview} />}
      {tab === "boss" && <BossTab key={editionId} edition={edition} posts={overview.posts} staff={staff} />}
      {edition && tab === "pilotage" && (
        <PilotageTab key={edition.id} edition={edition} overview={overview} staff={staff} accountId={session.accountId} />
      )}
      {!edition && tab !== "boss" && (
        <p>Aucune édition. {tab === "edition" ? "Ouvre « Nouvelle édition » pour préparer la chasse." : <Link href="/admin?tab=edition">Créer une édition</Link>}</p>
      )}
    </main>
  );
}
