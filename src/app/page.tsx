import Image from "next/image";
import Link from "next/link";
import hyene from "../../stickers/03_hyene_carte_boussole.png";

export default function Home() {
  return (
    <main className="home">
      <div>
        <p className="edition">ESP Dakar · DGI · Promotion 2026–2027</p>
        <h1>La Piste de la Hyène</h1>
        <p className="description">Une chasse au trésor en équipe sur le campus.</p>
        <Link href="/depart" className="game-button">Entrer dans la chasse</Link>
      </div>
      <Image
        className="mascotte"
        src={hyene}
        alt="La hyène tient une carte et une boussole."
        sizes="(max-width: 720px) 75vw, 380px"
        preload
      />
    </main>
  );
}
