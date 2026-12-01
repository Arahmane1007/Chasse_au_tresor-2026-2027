# La Piste de la Hyène

Chasse au trésor du Département Génie Informatique de l’ESP Dakar, promotion 2026–2027.

## Lancer l’application en local

Avec Node.js 22 et npm, depuis la racine du projet.

```powershell
npm ci
npm run dev
```

Ouvrir [la page d’accueil](http://localhost:3000).

## Démarrer PostgreSQL en local

Avec Docker Desktop démarré.

```powershell
Copy-Item .env.example .env.local
docker compose up -d --wait db
npm run db:migrate
Get-Content -Raw -Encoding utf8 scripts/edition-demo.sql | docker compose exec -T db psql -v ON_ERROR_STOP=1 -U piste_hyene -d piste_hyene
```

Le service PostgreSQL de développement écoute sur `127.0.0.1:55432`. Les identifiants de Compose servent uniquement à cette base locale.

## Essayer le carnet sur deux téléphones

Appliquer les migrations et charger l’édition de démonstration comme indiqué plus haut. En local, ouvrir le site et choisir **Entrer dans la chasse**. Le chef crée son compte, nomme son équipe, puis affiche le QR dans son carnet. Le coéquipier le scanne avec l’appareil photo et arrive directement sur le carnet de la même équipe.

Sur le Wi-Fi de développement, ajouter `APP_ORIGIN=http://<adresse-IP-du-PC>:3000` à `.env.local`, puis lancer `npm run dev -- --hostname 0.0.0.0`. Ouvrir cette même adresse sur les deux appareils. Sur un environnement partagé, configurer l’origine HTTPS publique dans `APP_ORIGIN`.

## Essayer l’énigme et le défi de démonstration

Une fois les migrations appliquées et l’édition de démonstration chargée, définis `DEMO_BOSS_PASSWORD` dans ton terminal puis lance `npm run demo:jeu`. Le script lance l’édition locale, prépare les comptes `boss-demo`, `finale-demo` et `admin-demo` avec ce mot de passe de démonstration et génère `demo-enigme.png`. Configure `APP_ORIGIN` avec l’adresse accessible sur les téléphones avant de générer le QR.

1. Créer une équipe et faire rejoindre un coéquipier par le QR d’invitation.
2. Ouvrir le QR de l’énigme depuis un téléphone et répondre **nord**. L’indice apparaît dans les deux carnets.
3. Ouvrir un autre navigateur ou une fenêtre privée, se connecter avec `boss-demo`, choisir l’équipe et lancer le défi. Le poste et le défi en cours apparaissent dans les carnets.
4. Choisir **Terminer sans valider** pour libérer le poste et permettre une nouvelle tentative, ou **Valider le défi** pour attribuer le fragment à l’équipe.
5. Lorsque le carnet affiche **Finale débloquée**, se connecter avec `finale-demo`, écouter la réponse **BOUSSOLE**, puis confirmer la bonne réponse et valider l’arrivée.
6. Consulter le classement provisoire avec `finale-demo` ou `admin-demo`. Choisir **Clôturer l’édition**, puis confirmer pour publier le classement.

Le carnet s’actualise toutes les cinq secondes quand il est visible, et dès le retour sur l’onglet ou à la reconnexion.

## Lancer les tests navigateur

Une fois le conteneur PostgreSQL démarré, créer une base dédiée. L’exemple suivant utilise Edge s’il est installé.

```powershell
docker compose exec -T db createdb -U piste_hyene piste_hyene_test
$env:TEST_DATABASE_URL = 'postgresql://piste_hyene:piste_hyene_dev@127.0.0.1:55432/piste_hyene_test'
$env:DATABASE_URL = $env:TEST_DATABASE_URL
npm run db:migrate
Remove-Item Env:DATABASE_URL
Get-Content -Raw -Encoding utf8 scripts/edition-demo.sql | docker compose exec -T db psql -v ON_ERROR_STOP=1 -U piste_hyene -d piste_hyene_test
$env:PLAYWRIGHT_BROWSER_CHANNEL = 'msedge'
npm run build
npm run test:e2e
```

Pour utiliser le Chromium de Playwright, installer le navigateur avec `npx playwright install chromium` et laisser `PLAYWRIGHT_BROWSER_CHANNEL` vide. Le test lance son propre serveur et utilise uniquement la base `_test`.

## Documents du projet

- [Cahier des charges fonctionnel](docs/Cahier-des-charges-fonctionnel.md)
- [Conception technique V1](docs/La%20Piste%20de%20la%20Hy%C3%A8ne%20%E2%80%94%20Conception%20technique%20V1.md)
- [Plan du premier parcours jouable](docs/Plan-demarrage-premier-parcours.md)
- [Stratégie d’implémentation en six lots](docs/Strategie-implementation.md)
