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
