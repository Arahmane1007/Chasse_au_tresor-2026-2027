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

## Documents du projet

- [Cahier des charges fonctionnel](docs/Cahier-des-charges-fonctionnel.md)
- [Conception technique V1](docs/La%20Piste%20de%20la%20Hy%C3%A8ne%20%E2%80%94%20Conception%20technique%20V1.md)
- [Plan du premier parcours jouable](docs/Plan-demarrage-premier-parcours.md)
- [Stratégie d’implémentation en six lots](docs/Strategie-implementation.md)
