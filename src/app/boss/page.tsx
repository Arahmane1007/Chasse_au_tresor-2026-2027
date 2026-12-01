import { redirect } from "next/navigation";
import { getSession } from "@/server/access/sessions";
import { getBossDashboard } from "@/server/progress/boss";
import { hyeneReseau } from "@/app/stickers";
import { GamePage } from "../game-ui";
import { logoutAction } from "../jeu-actions";
import { BossPanel } from "./boss-panel";

export const dynamic = "force-dynamic";

export default async function BossPage() {
  const session = await getSession();
  if (!session || session.role !== "boss") redirect("/depart");
  const post = await getBossDashboard(session.bossId);

  return (
    <GamePage
      title="Espace boss"
      eyebrow="Animation de poste · ESP Dakar"
      subtitle={post ? `Poste attribué : ${post.name}` : "En attente d’une édition active."}
      context="Espace boss"
      sticker={hyeneReseau}
      topbarRight={<form action={logoutAction}><button className="topbar-button">Se déconnecter</button></form>}
    >
      {post ? (
        <BossPanel key={post.attempt?.id ?? "idle"} post={post} />
      ) : (
        <section className="game-card card-sand">
          <p style={{ marginBottom: 0 }}>Aucun poste attribué dans une édition en cours.</p>
        </section>
      )}
    </GamePage>
  );
}
