import type { ReactNode } from "react";
import Link from "next/link";
import type { listStaff } from "@/server/access/staff-invitations";
import type { getAdminOverview } from "@/server/edition/admin";
import { getStandings } from "@/server/standings/standings";
import { CampusMap } from "../campus-map";
import { FinalePanel } from "../finale/finale-panel";
import {
  assignFirstPost, createEdition, deletePost, deleteRiddle, inviteStaff, launchEdition, resendStaff,
  resetLeader, savePost, saveRiddle, updateEdition,
} from "./actions";
import { AdminForm, RefreshPilotage } from "./form";
import { PostMapCoords } from "./map-picker";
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
    <section className={styles.section}>
      <RecordForm title="Nouvelle édition">
        <AdminForm action={createEdition} label="Créer l’édition" resetOnSuccess>
          <EditionFields />
        </AdminForm>
      </RecordForm>
    </section>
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
      <p className="game-hint" style={{ marginTop: "-0.45rem" }}>
        Insensible aux majuscules, accents, espaces en trop et apostrophes (’ ou &apos;).
      </p>
      <label>Indice<textarea name="clue" rows={2} defaultValue={riddle?.clue} maxLength={500} required /></label>
      <p className="game-hint" style={{ marginTop: "-0.45rem" }}>
        Indice de lieu révélé dans le coffre après une bonne réponse.
      </p>
      <label>Cachette<input name="hideout" defaultValue={riddle?.hideout ?? ""} maxLength={240} /></label>
      <PostMapCoords defaultX={riddle?.mapX} defaultY={riddle?.mapY} targetLabel="le QR code" />
      <label className="game-checkbox"><input type="checkbox" name="required" defaultChecked={riddle?.requiredForFinale ?? true} /> Requise pour la finale</label>
    </>
  );
}

function PostFields({
  post,
  bosses,
  assignedBossIds,
  finalePhrase,
}: {
  post?: Post;
  bosses: StaffList;
  assignedBossIds: Set<string>;
  finalePhrase: string | null;
}) {
  const availableBosses = bosses.filter(({ id }) => !assignedBossIds.has(id) || id === post?.bossId);
  return (
    <>
      <label>Nom du poste<input name="name" defaultValue={post?.name} maxLength={100} required /></label>
      <label>Défi<textarea name="challenge" rows={3} defaultValue={post?.challenge} maxLength={2000} required /></label>
      <div className={styles.fieldRow}>
        <label>Fragment<input name="fragment" defaultValue={post?.fragment} maxLength={240} required /></label>
        <label>Ordre du fragment<input type="number" name="fragmentOrder" min={1} max={10000} placeholder="Facultatif" defaultValue={post?.fragmentOrder ?? ""} /></label>
      </div>
      <p className="game-hint" style={{ marginTop: "-0.45rem" }}>
        {finalePhrase ? <>Réponse finale de l’édition : <strong>{finalePhrase}</strong>. </> : null}
        L’ordre du fragment est facultatif : il trie uniquement l’affichage dans le carnet (les équipes peuvent faire les boss dans n’importe quel ordre).
      </p>
      <label>Emplacement<input name="location" defaultValue={post?.location ?? ""} maxLength={160} /></label>
      <PostMapCoords defaultX={post?.mapX} defaultY={post?.mapY} />
      <label>Boss affecté
        <select name="bossId" defaultValue={post?.bossId ?? ""}>
          <option value="">À affecter</option>
          {availableBosses.map(({ id, username, active }) => (
            <option key={id} value={id}>{username}{active ? "" : " (activation en attente)"}</option>
          ))}
        </select>
      </label>
      {availableBosses.length === 0 && (
        <p className="game-hint" style={{ marginTop: "-0.45rem" }}>
          Aucun boss libre disponible. Invite un nouveau boss dans l’onglet Boss.
        </p>
      )}
      <label className="game-checkbox"><input type="checkbox" name="required" defaultChecked={post?.requiredForFinale ?? true} /> Requis pour la finale</label>
    </>
  );
}

export function EditionTab({ edition, overview, staff }: { edition: Edition; overview: Overview; staff: StaffList }) {
  const editable = edition.status === "preparation";
  const bosses = staff.filter(({ role }) => role === "boss");
  const assignedBossIds = new Set(overview.posts.map((post) => post.bossId).filter((id): id is string => Boolean(id)));

  return (
    <>
      <section className={styles.section} aria-labelledby="edition-finale">
        <div className="section-head">
          <h2 id="edition-finale" style={{ margin: 0 }}>Paramètres et finale</h2>
          <Link className="game-button game-button-secondary" href={`/admin/${edition.id}/qr`}>
            Voir les QR à imprimer
          </Link>
        </div>
        <dl className={styles.metadata}>
          <div><dt>Identifiant</dt><dd>{edition.slug}</dd></div>
          <div><dt>Chambre finale</dt><dd>{edition.finaleLocation || "À renseigner"}</dd></div>
          <div><dt>Réponse finale</dt><dd>{edition.finalePhrase || "À renseigner"}</dd></div>
        </dl>
        {editable && (
          <RecordForm title="Modifier l’édition">
            <AdminForm action={updateEdition.bind(null, edition.id)} label="Enregistrer l’édition">
              <EditionFields edition={edition} />
            </AdminForm>
          </RecordForm>
        )}
      </section>

      <div className={styles.columns}>
        <section className={styles.section} aria-labelledby="edition-enigmes">
          <div className="section-head">
            <h2 id="edition-enigmes" style={{ margin: 0 }}>Énigmes</h2>
            <span className="pill pill-gold">{overview.riddles.length}</span>
          </div>
          {editable && (
            <RecordForm title="Nouvelle énigme">
              <AdminForm action={saveRiddle.bind(null, edition.id, null)} label="Enregistrer l’énigme" resetOnSuccess>
                <RiddleFields />
              </AdminForm>
            </RecordForm>
          )}
          {overview.riddles.length === 0 && <p className="game-hint">Aucune énigme configurée.</p>}
          {overview.riddles.map((riddle) => (
            <RecordForm key={riddle.id} title={riddle.title}>
              {editable ? (
                <>
                  <AdminForm action={saveRiddle.bind(null, edition.id, riddle.id)} label="Enregistrer l’énigme">
                    <RiddleFields riddle={riddle} />
                  </AdminForm>
                  <div className="danger-divider">
                    <AdminForm action={deleteRiddle.bind(null, edition.id, riddle.id)} label="Supprimer cette énigme" />
                  </div>
                </>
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
          <div className="section-head">
            <h2 id="edition-postes" style={{ margin: 0 }}>Postes</h2>
            <span className="pill pill-available">{overview.posts.length}</span>
          </div>
          {editable && (
            <RecordForm title="Nouveau poste">
              <AdminForm action={savePost.bind(null, edition.id, null)} label="Enregistrer le poste" resetOnSuccess>
                <PostFields bosses={bosses} assignedBossIds={assignedBossIds} finalePhrase={edition.finalePhrase} />
              </AdminForm>
            </RecordForm>
          )}
          {overview.posts.length === 0 && <p className="game-hint">Aucun poste configuré.</p>}
          {overview.posts.map((post) => (
            <RecordForm key={post.id} title={post.name} id={`poste-${post.id}`}>
              {editable ? (
                <>
                  <AdminForm action={savePost.bind(null, edition.id, post.id)} label="Enregistrer le poste">
                    <PostFields post={post} bosses={bosses} assignedBossIds={assignedBossIds} finalePhrase={edition.finalePhrase} />
                  </AdminForm>
                  <div className="danger-divider">
                    <AdminForm action={deletePost.bind(null, edition.id, post.id)} label="Supprimer ce poste" />
                  </div>
                </>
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
        <h2 id="edition-carte">Carte du campus (postes et QR)</h2>
        <CampusMap
          posts={overview.posts}
          riddles={overview.riddles.map((riddle) => ({
            id: riddle.id,
            label: riddle.title,
            mapX: riddle.mapX,
            mapY: riddle.mapY,
          }))}
        />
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
      <div className="section-head">
        <h2 id="equipes-titre" style={{ margin: 0 }}>Équipes inscrites</h2>
        <span className="pill pill-gold">{teams.length} équipe{teams.length > 1 ? "s" : ""}</span>
      </div>
      {teams.length === 0 && <p className="game-hint">Aucune équipe inscrite.</p>}
      {teams.length > 0 && edition.status !== "closed" && posts.length === 0 && (
        <p className="callout">Configure un poste dans l’onglet Édition pour attribuer les premiers défis.</p>
      )}
      <div className={styles.columns}>
        {teams.map((team) => (
          <article className="game-card" key={team.id}>
            <div className="section-head">
              <h3 style={{ margin: 0 }}>{team.name}</h3>
              <span className={`pill ${team.firstPostId ? "pill-available" : "pill-busy"}`}>
                {team.firstPostId ? "Départ prêt" : "Sans premier défi"}
              </span>
            </div>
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
                  <input name="password" type="password" autoComplete="new-password" minLength={5} maxLength={256} required />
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
const deliveryStatuses = {
  pending: { label: "Envoi en attente", tone: "pill-neutral" },
  sending: { label: "Envoi en cours", tone: "pill-gold" },
  sent: { label: "Invitation envoyée", tone: "pill-done" },
  failed: { label: "Échec de l’envoi", tone: "pill-danger" },
} as const;
const invitationDate = new Intl.DateTimeFormat("fr-SN", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Dakar" });

export function BossTab({ edition, posts, staff }: { edition: Edition | null; posts: Post[]; staff: StaffList }) {
  return (
    <div className={styles.columns}>
      <section className={styles.section} aria-labelledby="boss-invitations">
        <h2 id="boss-invitations">Invitations et activation</h2>
        <AdminForm action={inviteStaff} label="Envoyer l’invitation" resetOnSuccess>
          <label>Pseudo (facultatif)
            <input
              name="username"
              minLength={3}
              maxLength={32}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="Généré depuis l’e-mail si vide"
            />
          </label>
          <label>Adresse e-mail<input type="email" name="email" maxLength={254} required /></label>
          <label>Rôle
            <select name="role" defaultValue="boss">
              <option value="boss">Boss</option>
              <option value="final_boss">Boss final</option>
            </select>
          </label>
        </AdminForm>
        <div className="stack">
          {staff.map((account) => {
            const delivery = account.deliveryStatus ? deliveryStatuses[account.deliveryStatus] : null;
            return (
              <article key={account.id} className="game-card">
                <div className="section-head">
                  <h3 style={{ margin: 0 }}>{account.username}</h3>
                  <span className={`pill ${account.active ? "pill-available" : delivery?.tone ?? "pill-busy"}`}>
                    <span className="pill-dot" aria-hidden="true" />
                    {account.active ? "Activé" : "En attente d’activation"}
                  </span>
                </div>
                <dl className={styles.metadata}>
                  <div><dt>Rôle</dt><dd>{staffRoles[account.role]}</dd></div>
                  {account.email && <div><dt>Adresse e-mail</dt><dd>{account.email}</dd></div>}
                  {!account.active && delivery && (
                    <div>
                      <dt>Invitation</dt>
                      <dd><span className={`pill ${delivery.tone}`}>{delivery.label}</span></dd>
                    </div>
                  )}
                  {!account.active && account.expiresAt && (
                    <div>
                      <dt>Date d’expiration</dt>
                      <dd><time dateTime={account.expiresAt.toISOString()}>{invitationDate.format(account.expiresAt)}</time></dd>
                    </div>
                  )}
                </dl>
                {!account.active && account.email && (
                  <AdminForm action={resendStaff.bind(null, account.id)} label="Renvoyer l’invitation" />
                )}
              </article>
            );
          })}
        </div>
      </section>

      <section className={styles.section} aria-labelledby="boss-affectations">
        <h2 id="boss-affectations">Affectations aux postes</h2>
        {posts.length ? (
          <ul className={styles.postList}>
            {posts.map((post) => (
              <li key={post.id}>
                {edition?.status === "preparation" ? (
                  <Link className="game-link" style={{ minHeight: "auto" }} href={{ pathname: "/admin", query: { edition: edition.id, tab: "edition" }, hash: `poste-${post.id}` }}>
                    {post.name}
                  </Link>
                ) : <strong>{post.name}</strong>}
                <span className={`pill ${post.bossName ? "pill-available" : "pill-busy"}`}>
                  {post.bossName || "À affecter"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="game-hint">
            {edition ? "Aucun poste configuré pour cette édition." : "Crée une édition pour affecter des postes."}
          </p>
        )}
      </section>
    </div>
  );
}

function postAvailability(post: Post, status: Edition["status"], activeBosses: Set<string>) {
  if (status === "closed") return { label: "Fermé", tone: "pill-neutral" };
  if (!post.bossId) return { label: "Sans boss", tone: "pill-danger" };
  if (status === "in_progress") return post.busy ? { label: "En défi", tone: "pill-busy" } : { label: "Disponible", tone: "pill-available" };
  return activeBosses.has(post.bossId)
    ? { label: "Prêt", tone: "pill-available" }
    : { label: "Boss en attente d’activation", tone: "pill-busy" };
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
  const finaleReady = Boolean(edition.finalePhrase?.trim() && edition.finaleLocation?.trim());
  const finalBossActive = staff.some(({ role, active }) => role === "final_boss" && active);
  const missingBossCount = posts.filter((post) => !post.bossId || !activeBosses.has(post.bossId)).length;

  return (
    <>
      <div className={styles.pilotageBar}>
        <p className="game-hint" style={{ margin: 0 }}>
          {edition.status === "closed"
            ? "L’édition est clôturée et le classement est public."
            : "Actualisation automatique toutes les 10 secondes."}
        </p>
        <RefreshPilotage live={edition.status !== "closed"} />
      </div>

      <div className={styles.columns}>
        <section className={styles.section} aria-labelledby="pilotage-preparation">
          <h2 id="pilotage-preparation">{preparing ? "Préparation" : "Progression"}</h2>
          <dl className={styles.kpiGrid}>
            <div className={styles.kpiCard}>
              <dt>Équipes inscrites</dt>
              <dd>{teams.length}</dd>
            </div>
            <div className={styles.kpiCard}>
              <dt>{preparing ? "Équipes sans premier défi" : "Arrivées validées"}</dt>
              <dd>{preparing ? teams.filter((team) => !team.firstPostId).length : ranking?.rows?.filter((team) => team.arrived).length ?? 0}</dd>
            </div>
            <div className={styles.kpiCard}>
              <dt>Énigmes configurées</dt>
              <dd>{riddles.length}</dd>
            </div>
            <div className={styles.kpiCard}>
              <dt>Postes configurés</dt>
              <dd>{posts.length}</dd>
            </div>
          </dl>

          {preparing && (
            <>
              <ul className={styles.checklist}>
                <li>
                  <span>Finale {finaleReady ? "configurée" : "à compléter"}.</span>
                  <span className={`pill ${finaleReady ? "pill-available" : "pill-busy"}`}>{finaleReady ? "OK" : "Requis"}</span>
                </li>
                <li>
                  <span>Boss final {finalBossActive ? "activé" : "à activer"}.</span>
                  <span className={`pill ${finalBossActive ? "pill-available" : "pill-busy"}`}>{finalBossActive ? "OK" : "Requis"}</span>
                </li>
                <li>
                  <span>Postes sans boss actif <strong>{missingBossCount}</strong></span>
                  <span className={`pill ${missingBossCount === 0 ? "pill-available" : "pill-busy"}`}>{missingBossCount === 0 ? "OK" : "À vérifier"}</span>
                </li>
              </ul>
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
              {posts.map((post) => {
                const state = postAvailability(post, edition.status, activeBosses);
                return (
                  <li key={post.id}>
                    <strong>{post.name}</strong>
                    <span className={`pill ${state.tone}`}>
                      <span className="pill-dot" aria-hidden="true" />
                      {state.label}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="game-hint">Aucun poste configuré.</p>
          )}
        </section>
      </div>

      <section className={styles.section} aria-labelledby="pilotage-classement">
        <h2 id="pilotage-classement">{title}</h2>
        {ranking?.rows?.length ? (
          <div className="table-wrap" tabIndex={0} role="region" aria-label={title}>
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
          </div>
        ) : (
          <p className="game-hint">Aucune équipe inscrite.</p>
        )}
      </section>

      <FinalePanel editionId={edition.id} accountId={accountId} open={open} canValidate={false} candidates={[]} />
    </>
  );
}
