import type { ReactNode } from "react";
import Link from "next/link";
import type { listStaff } from "@/server/access/staff-invitations";
import type { getAdminOverview } from "@/server/edition/admin";
import { getStandings } from "@/server/standings/standings";
import { CampusMap } from "../campus-map";
import { FinalePanel } from "../finale/finale-panel";
import {
  assignFirstPost, createEdition, inviteStaff, launchEdition, resendStaff,
  resetLeader, savePost, saveRiddle, updateEdition,
} from "./actions";
import { AdminForm, RefreshPilotage } from "./form";
import styles from "./admin.module.css";

type Overview = Awaited<ReturnType<typeof getAdminOverview>>;
type Edition = NonNullable<Overview["edition"]>;
type Riddle = Overview["riddles"][number];
type Post = Overview["posts"][number];
type StaffList = Awaited<ReturnType<typeof listStaff>>;

function RecordForm({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <details className={styles.record} id={id}>
      <summary>{title}</summary>
      <div>{children}</div>
    </details>
  );
}

function EditionFields({ edition }: { edition?: Edition }) {
  return (
    <>
      <label>Titre de l’édition<input name="title" defaultValue={edition?.title} maxLength={100} required /></label>
      <label>Identifiant de l’édition
        <input name="slug" defaultValue={edition?.slug} pattern="[a-z0-9](?:[a-z0-9\-]{0,62}[a-z0-9])?"
          maxLength={64} autoCapitalize="none" spellCheck={false} readOnly={Boolean(edition)} required />
      </label>
      <label>Réponse finale<input name="finalePhrase" defaultValue={edition?.finalePhrase ?? ""} maxLength={200} /></label>
      <label>Chambre finale<input name="finaleLocation" defaultValue={edition?.finaleLocation ?? ""} maxLength={160} /></label>
    </>
  );
}

export function NewEdition() {
  return (
    <RecordForm title="Nouvelle édition">
      <AdminForm action={createEdition} label="Créer l’édition" resetOnSuccess>
        <EditionFields />
      </AdminForm>
    </RecordForm>
  );
}

function RiddleFields({ riddle }: { riddle?: Riddle }) {
  return (
    <>
      <label>Titre de l’énigme<input name="title" defaultValue={riddle?.title} maxLength={100} required /></label>
      <label>Énoncé<textarea name="prompt" rows={3} defaultValue={riddle?.prompt} maxLength={2000} required /></label>
      <label>Réponses acceptées
        <textarea name="answers" rows={3} placeholder="Une réponse par ligne"
          defaultValue={riddle?.answers.join("\n")} maxLength={4000} required />
      </label>
      <label>Indice<textarea name="clue" rows={2} defaultValue={riddle?.clue} maxLength={500} required /></label>
      <label>Cachette<input name="hideout" defaultValue={riddle?.hideout ?? ""} maxLength={240} /></label>
      <label className="game-checkbox"><input type="checkbox" name="required" defaultChecked={riddle?.requiredForFinale ?? true} /> Requise pour la finale</label>
    </>
  );
}

function PostFields({ post, bosses }: { post?: Post; bosses: StaffList }) {
  return (
    <>
      <label>Nom du poste<input name="name" defaultValue={post?.name} maxLength={100} required /></label>
      <label>Défi<textarea name="challenge" rows={3} defaultValue={post?.challenge} maxLength={2000} required /></label>
      <div className={styles.fieldRow}>
        <label>Fragment<input name="fragment" defaultValue={post?.fragment} maxLength={240} required /></label>
        <label>Ordre du fragment<input type="number" name="fragmentOrder" min={1} max={10000} defaultValue={post?.fragmentOrder ?? ""} /></label>
      </div>
      <label>Emplacement<input name="location" defaultValue={post?.location ?? ""} maxLength={160} /></label>
      <div className={styles.fieldRow}>
        <label>Position horizontale (%)<input type="number" name="mapX" min={0} max={100} defaultValue={post?.mapX ?? ""} /></label>
        <label>Position verticale (%)<input type="number" name="mapY" min={0} max={100} defaultValue={post?.mapY ?? ""} /></label>
      </div>
      <p className="game-hint">Mesure depuis le bord gauche et le haut de la carte. Renseigne les deux positions pour afficher le repère.</p>
      <label>Boss affecté
        <select name="bossId" defaultValue={post?.bossId ?? ""}>
          <option value="">À affecter</option>
          {bosses.map(({ id, username, active }) => (
            <option key={id} value={id}>{username}{active ? "" : " (activation en attente)"}</option>
          ))}
        </select>
      </label>
      <label className="game-checkbox"><input type="checkbox" name="required" defaultChecked={post?.requiredForFinale ?? true} /> Requis pour la finale</label>
    </>
  );
}

export function EditionTab({ edition, overview, staff }: { edition: Edition; overview: Overview; staff: StaffList }) {
  const editable = edition.status === "preparation";
  const bosses = staff.filter(({ role }) => role === "boss");

  return (
    <>
      <section className={styles.section} aria-labelledby="edition-finale">
        <h2 id="edition-finale">Paramètres et finale</h2>
        {editable && (
          <RecordForm title="Modifier l’édition">
            <AdminForm action={updateEdition.bind(null, edition.id)} label="Enregistrer l’édition">
              <EditionFields edition={edition} />
            </AdminForm>
          </RecordForm>
        )}
        <p><Link href={`/admin/${edition.id}/qr`}>Voir les QR à imprimer</Link></p>
        <dl className={styles.metadata}>
          <div><dt>Identifiant</dt><dd>{edition.slug}</dd></div>
          <div><dt>Chambre finale</dt><dd>{edition.finaleLocation || "À renseigner"}</dd></div>
          <div><dt>Réponse finale</dt><dd>{edition.finalePhrase || "À renseigner"}</dd></div>
        </dl>
      </section>

      <div className={styles.columns}>
        <section className={styles.section} aria-labelledby="edition-enigmes">
          <h2 id="edition-enigmes">Énigmes</h2>
          {editable && (
            <RecordForm title="Nouvelle énigme">
              <AdminForm action={saveRiddle.bind(null, edition.id, null)} label="Enregistrer l’énigme" resetOnSuccess>
                <RiddleFields />
              </AdminForm>
            </RecordForm>
          )}
          {overview.riddles.length === 0 && <p>Aucune énigme configurée.</p>}
          {overview.riddles.map((riddle) => (
            <RecordForm key={riddle.id} title={riddle.title}>
              {editable ? (
                <AdminForm action={saveRiddle.bind(null, edition.id, riddle.id)} label="Enregistrer l’énigme">
                  <RiddleFields riddle={riddle} />
                </AdminForm>
              ) : (
                <>
                  <p>{riddle.prompt}</p>
                  <dl className={styles.metadata}>
                    <div><dt>Réponses acceptées</dt><dd>{riddle.answers.join(", ")}</dd></div>
                    <div><dt>Indice</dt><dd>{riddle.clue}</dd></div>
                    <div><dt>Cachette</dt><dd>{riddle.hideout || "À renseigner"}</dd></div>
                    <div><dt>Requise pour la finale</dt><dd>{riddle.requiredForFinale ? "Oui" : "Non"}</dd></div>
                  </dl>
                </>
              )}
            </RecordForm>
          ))}
        </section>

        <section className={styles.section} aria-labelledby="edition-postes">
          <h2 id="edition-postes">Postes</h2>
          {editable && (
            <RecordForm title="Nouveau poste">
              <AdminForm action={savePost.bind(null, edition.id, null)} label="Enregistrer le poste" resetOnSuccess>
                <PostFields bosses={bosses} />
              </AdminForm>
            </RecordForm>
          )}
          {overview.posts.length === 0 && <p>Aucun poste configuré.</p>}
          {overview.posts.map((post) => (
            <RecordForm key={post.id} title={post.name} id={`poste-${post.id}`}>
              {editable ? (
                <AdminForm action={savePost.bind(null, edition.id, post.id)} label="Enregistrer le poste">
                  <PostFields post={post} bosses={bosses} />
                </AdminForm>
              ) : (
                <>
                  <p>{post.challenge}</p>
                  <dl className={styles.metadata}>
                    <div><dt>Fragment</dt><dd>{post.fragment}</dd></div>
                    <div><dt>Ordre du fragment</dt><dd>{post.fragmentOrder ?? "Non défini"}</dd></div>
                    <div><dt>Boss affecté</dt><dd>{post.bossName || "À affecter"}</dd></div>
                    <div><dt>Emplacement</dt><dd>{post.location || "À renseigner"}</dd></div>
                    <div><dt>Requis pour la finale</dt><dd>{post.requiredForFinale ? "Oui" : "Non"}</dd></div>
                  </dl>
                </>
              )}
            </RecordForm>
          ))}
        </section>
      </div>

      <section className={styles.section} aria-labelledby="edition-carte">
        <h2 id="edition-carte">Carte des postes</h2>
        <CampusMap posts={overview.posts} />
      </section>
    </>
  );
}

export function TeamsTab({ edition, overview }: { edition: Edition; overview: Overview }) {
  const { posts, teams } = overview;
  const canAssign = edition.status !== "closed" && posts.length > 0;
  const postsById = new Map(posts.map((post) => [post.id, post.name]));

  return (
    <section className={styles.section} aria-labelledby="equipes-titre">
      <h2 id="equipes-titre">Équipes inscrites</h2>
      {teams.length === 0 && <p>Aucune équipe inscrite.</p>}
      {teams.length > 0 && edition.status !== "closed" && posts.length === 0 && <p>Configure un poste dans l’onglet Édition pour attribuer les premiers défis.</p>}
      <div className={styles.columns}>
        {teams.map((team) => (
          <article className="game-card" key={team.id}>
            <h3>{team.name}</h3>
            <dl className={styles.metadata}>
              <div><dt>Pseudo du chef</dt><dd>{team.username}</dd></div>
              <div><dt>Premier défi attribué</dt><dd>{postsById.get(team.firstPostId ?? "") || "À attribuer"}</dd></div>
            </dl>
            {canAssign && (
              <AdminForm action={assignFirstPost.bind(null, edition.id, team.id)} label="Attribuer le premier défi">
                <label>Premier défi
                  <select name="postId" defaultValue={team.firstPostId ?? ""}>
                    <option value="">Aucun poste attribué</option>
                    {posts.map((post) => <option key={post.id} value={post.id}>{post.name}</option>)}
                  </select>
                </label>
              </AdminForm>
            )}
            <RecordForm title="Récupération de l’accès du chef">
              <p className="game-hint">Vérifie l’identité du chef avant de réinitialiser son mot de passe.</p>
              <AdminForm action={resetLeader.bind(null, edition.id, team.id)} label="Réinitialiser le mot de passe" resetOnSuccess>
                <label>Nouveau mot de passe
                  <input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={256} required />
                </label>
              </AdminForm>
            </RecordForm>
          </article>
        ))}
      </div>
    </section>
  );
}

const staffRoles = { boss: "Boss", final_boss: "Boss final", admin: "Administrateur" };
const deliveryStatuses = { pending: "Envoi en attente", sending: "Envoi en cours", sent: "Invitation envoyée", failed: "Échec de l’envoi" };
const invitationDate = new Intl.DateTimeFormat("fr-SN", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Dakar" });

export function BossTab({ edition, posts, staff }: { edition: Edition | null; posts: Post[]; staff: StaffList }) {
  return (
    <div className={styles.columns}>
      <section className={styles.section} aria-labelledby="boss-invitations">
        <h2 id="boss-invitations">Invitations et activation</h2>
        <AdminForm action={inviteStaff} label="Envoyer l’invitation" resetOnSuccess>
          <label>Pseudo
            <input name="username" minLength={3} maxLength={32} autoComplete="off" autoCapitalize="none" spellCheck={false} required />
          </label>
          <label>Adresse e-mail<input type="email" name="email" maxLength={254} required /></label>
          <label>Rôle
            <select name="role" defaultValue="boss">
              <option value="boss">Boss</option>
              <option value="final_boss">Boss final</option>
            </select>
          </label>
        </AdminForm>
        {staff.map((account) => (
          <article key={account.id} className="game-card">
            <h3>{account.username}</h3>
            <dl className={styles.metadata}>
              <div><dt>Rôle</dt><dd>{staffRoles[account.role]}</dd></div>
              {account.email && <div><dt>Adresse e-mail</dt><dd>{account.email}</dd></div>}
              <div><dt>Compte</dt><dd>{account.active ? "Activé" : "En attente d’activation"}</dd></div>
              {!account.active && account.deliveryStatus && <div><dt>Invitation</dt><dd>{deliveryStatuses[account.deliveryStatus]}</dd></div>}
              {!account.active && account.expiresAt && (
                <div>
                  <dt>Date d’expiration</dt>
                  <dd><time dateTime={account.expiresAt.toISOString()}>{invitationDate.format(account.expiresAt)}</time></dd>
                </div>
              )}
            </dl>
            {!account.active && account.email && <AdminForm action={resendStaff.bind(null, account.id)} label="Renvoyer l’invitation" />}
          </article>
        ))}
      </section>
      <section className={styles.section} aria-labelledby="boss-affectations">
        <h2 id="boss-affectations">Affectations aux postes</h2>
        {posts.length ? (
          <ul className={styles.postList}>
            {posts.map((post) => (
              <li key={post.id}>
                {edition?.status === "preparation" ? (
                  <Link href={{ pathname: "/admin", query: { edition: edition.id, tab: "edition" }, hash: `poste-${post.id}` }}>{post.name}</Link>
                ) : <strong>{post.name}</strong>}
                <span>{post.bossName || "À affecter"}</span>
              </li>
            ))}
          </ul>
        ) : <p>{edition ? "Aucun poste configuré pour cette édition." : "Crée une édition pour affecter des postes."}</p>}
      </section>
    </div>
  );
}

function postAvailability(post: Post, status: Edition["status"], activeBosses: Set<string>) {
  if (status === "closed") return "Fermé";
  if (!post.bossId) return "Sans boss";
  if (status === "in_progress") return post.busy ? "En défi" : "Disponible";
  return activeBosses.has(post.bossId) ? "Prêt" : "Boss en attente d’activation";
}

export async function PilotageTab({ edition, overview, staff, accountId }: {
  edition: Edition;
  overview: Overview;
  staff: StaffList;
  accountId: string;
}) {
  const { posts, riddles, teams } = overview;
  const ranking = await getStandings(edition.slug, true);
  const preparing = edition.status === "preparation";
  const open = edition.status === "in_progress";
  const title = edition.status === "closed" ? "Classement final" : "Classement provisoire";
  const activeBosses = new Set(staff.filter(({ role, active }) => role === "boss" && active).map(({ id }) => id));

  return (
    <>
      <RefreshPilotage live={edition.status !== "closed"} />
      <div className={styles.columns}>
        <section className={styles.section} aria-labelledby="pilotage-preparation">
          <h2 id="pilotage-preparation">{preparing ? "Préparation" : "Progression"}</h2>
          <dl className={`game-counts ${styles.counts}`}>
            <div><dt>Équipes inscrites</dt><dd>{teams.length}</dd></div>
            <div><dt>{preparing ? "Équipes sans premier défi" : "Arrivées validées"}</dt>
              <dd>{preparing ? teams.filter((team) => !team.firstPostId).length : ranking?.rows?.filter((team) => team.arrived).length ?? 0}</dd>
            </div>
            <div><dt>Énigmes configurées</dt><dd>{riddles.length}</dd></div>
            <div><dt>Postes configurés</dt><dd>{posts.length}</dd></div>
          </dl>
          {preparing && (
            <>
              <p>Finale {edition.finalePhrase?.trim() && edition.finaleLocation?.trim() ? "configurée" : "à compléter"}.</p>
              <p>Boss final {staff.some(({ role, active }) => role === "final_boss" && active) ? "activé" : "à activer"}.</p>
              <p>Postes sans boss actif <strong>{posts.filter((post) => !post.bossId || !activeBosses.has(post.bossId)).length}</strong></p>
              <AdminForm action={launchEdition.bind(null, edition.id)} label="Lancer la chasse">
                <label className="game-checkbox"><input type="checkbox" name="confirmed" required /> Confirmer le lancement</label>
              </AdminForm>
            </>
          )}
        </section>
        <section className={styles.section} aria-labelledby="pilotage-postes">
          <h2 id="pilotage-postes">Disponibilité des postes</h2>
          {posts.length ? (
            <ul className={styles.postList}>
              {posts.map((post) => (
                <li key={post.id}>
                  <strong>{post.name}</strong>
                  <span>{postAvailability(post, edition.status, activeBosses)}</span>
                </li>
              ))}
            </ul>
          ) : <p>Aucun poste configuré.</p>}
        </section>
      </div>
      <section className={styles.section} aria-labelledby="pilotage-classement">
        <h2 id="pilotage-classement">{title}</h2>
        {ranking?.rows?.length ? (
          <table className="standings">
            <thead><tr><th scope="col">Place</th><th scope="col">Équipe</th><th scope="col">Indices et fragments</th></tr></thead>
            <tbody>{ranking.rows.map((team) => (
              <tr key={team.id}>
                <td>{team.place}</td>
                <th scope="row">{team.name}{team.arrived && <small>Arrivée validée</small>}</th>
                <td>{team.score}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : <p>Aucune équipe inscrite.</p>}
      </section>
      <FinalePanel editionId={edition.id} accountId={accountId} open={open} canValidate={false} candidates={[]} />
    </>
  );
}
