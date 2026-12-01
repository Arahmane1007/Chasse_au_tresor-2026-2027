# Préproduction et recette terrain

## Déployer sur Dokploy

La préproduction utilise `bouki.treasure-hunt.abdoudev.com`. Préparer l’enregistrement DNS vers le VPS Dokploy et un projet Docker Compose distinct pour cette édition de test.

1. Dans Dokploy, connecter le dépôt GitHub et choisir la branche à vérifier. Indiquer `compose.preprod.yaml` comme chemin du fichier Compose et conserver le mode Docker Compose.
2. Dans **Environment**, renseigner les variables de `.env.preprod.example`. Choisir un mot de passe PostgreSQL propre à cet environnement et construire `DATABASE_URL` sous la forme `postgresql://<utilisateur>:<mot-de-passe-encodé>@db:5432/<base>`. Renseigner l’origine publique HTTPS dans `APP_ORIGIN` et les identifiants Brevo dans les variables serveur.
3. Dans **Domains**, ajouter `bouki.treasure-hunt.abdoudev.com` au service `app`, port interne `3000`, chemin `/`, avec HTTPS. Contrôler dans **Preview Compose** que `app` reste connecté au réseau `database` et que le domaine cible ce seul service. PostgreSQL conserve son volume nommé et son réseau privé.
4. Déployer puis vérifier la sortie de `migrate` et la santé de `app`. Le service `migrate` termine avec le code 0 après les migrations. La sonde `/api/health` répond 200 quand la base migrée est accessible. Vérifier ensuite l’accueil, l’ouverture de session et les visuels depuis le domaine HTTPS.

Références pour les champs et la prévisualisation Dokploy. [Docker Compose](https://docs.dokploy.com/docs/core/docker-compose) · [Domaines Docker Compose](https://docs.dokploy.com/docs/core/docker-compose/domains)

Pour les commandes côté serveur, se placer dans le répertoire du déploiement. Relever le nom exact du projet dans `docker compose ls` et le fichier d’environnement du déploiement, puis exporter les deux valeurs. Vérifier que `ps` affiche les conteneurs `db` et `app` attendus.

```sh
export COMPOSE_PROJECT_NAME='nom-du-projet-dokploy'
export COMPOSE_ENV_FILES='/chemin/vers/le/fichier-environnement'
docker compose -f compose.preprod.yaml ps db app
```

Pour créer le premier administrateur, fournir `ADMIN_PSEUDO` et `ADMIN_PASSWORD` au processus puis exécuter la commande suivante.

```sh
docker compose -f compose.preprod.yaml run --rm -e ADMIN_PSEUDO -e ADMIN_PASSWORD migrate npm run admin:create
```

Préparer une édition fictive dans l’espace organisateur avec au moins une énigme, un poste, un boss et un boss final. Utiliser des adresses de recette autorisées pour vérifier l’envoi et l’activation via Brevo.

## Sauvegarder et restaurer PostgreSQL

Dans les destinations Dokploy, configurer un bucket privé compatible S3 hébergé hors du VPS. Dans **Backups** du projet Compose, choisir PostgreSQL, service `db`, le nom de la base et un préfixe dédié à cette préproduction. Planifier une sauvegarde quotidienne, par exemple `0 2 * * *` en UTC, puis lancer une sauvegarde manuelle. Vérifier dans l’historique Dokploy et dans le bucket que le fichier est arrivé. Mesurer le délai complet avant d’activer le rythme `*/5 * * * *` pendant la chasse. L’intervalle de cinq minutes s’applique si l’export et le transfert tiennent dans cette durée. [Sauvegardes PostgreSQL dans Dokploy](https://docs.dokploy.com/docs/core/databases/backups)

Le script accepte le format PostgreSQL custom brut et le format custom compressé en gzip produit par Dokploy. Utiliser une archive de confiance issue de la destination privée. Sur une stack de recette, préparer un répertoire privé `backups/` et l’environnement Compose correspondant, puis lancer les commandes.

```sh
node scripts/postgres-archive.mjs backup backups/preprod.dump
node scripts/postgres-archive.mjs restore backups/preprod.dump
node scripts/postgres-archive.mjs restore backups/archive-dokploy.dump.gz
```

La restauration crée une base distincte et affiche les nombres d’éditions, d’équipes, d’indices, de fragments et d’arrivées. Comparer ces valeurs au relevé de sauvegarde. Pour ouvrir l’application sur la copie et vérifier un carnet et le classement, relancer avec `--keep`, puis connecter une instance de recette à la base indiquée. Valider le contenu avant de changer la connexion d’une instance à rétablir. Relever l’horodatage du fichier, la durée de sauvegarde, la durée de restauration et le dernier état de jeu retrouvé. [Format d’archive et restauration Dokploy](https://docs.dokploy.com/docs/core/databases/restore) · [pg_restore 17](https://www.postgresql.org/docs/17/app-pgrestore.html)

## Mesurer la charge

Préparer une stack de charge et une base vierge dédiée dont le nom se termine par `_load`. Appliquer les migrations. Lancer le script depuis le service `migrate`, qui hérite de `DATABASE_URL` et accède à PostgreSQL par le réseau privé. Exporter `LOAD_BASE_URL` pour l’adresse atteinte par k6 et `LOAD_ORIGIN` pour l’origine configurée dans l’application. Sur le VPS, utiliser l’URL HTTPS autorisée de la stack de charge pour les deux. Depuis un conteneur local, l’adresse de transport peut être `http://app:3000` tandis que l’origine canonique reste celle du navigateur local.

```sh
mkdir -p -m 700 test-results/load

load_data() {
  docker compose -f compose.preprod.yaml run --rm --no-deps -T \
    --user "$(id -u):$(id -g)" --volume "$PWD/test-results/load:/load" \
    -e LOAD_BASE_URL -e LOAD_ORIGIN migrate \
    node scripts/preprod-load.mjs "$1" /load/manifest.json
}
load_data seed

k6 run --no-usage-report \
  -e LOAD_MANIFEST=test-results/load/manifest.json \
  -e LOAD_BASE_URL="$LOAD_BASE_URL" -e LOAD_ORIGIN="$LOAD_ORIGIN" \
  -e PHASE_SECONDS=30 --summary-export=test-results/load/summary.json \
  tests/load/carnet.k6.js

load_data verify
```

Le fichier de données contient des sessions synthétiques temporaires. Le garder dans le dossier privé de recette, puis le supprimer en fin d’essai. Chaque mesure complète démarre avec un jeu de données vierge pour distinguer les validations créées pendant l’essai des confirmations déjà enregistrées.

Le scénario comprend un pic, puis des paliers à 60 et 120 lectures par seconde. Avec un carnet actualisé toutes les cinq secondes, cela correspond à 300 et 600 téléphones actifs. Il soumet aussi deux bonnes réponses simultanées depuis des sessions de la même équipe. Vérifier un p95 inférieur à 500 ms sur chaque palier, zéro itération perdue, et une résolution enregistrée pour chaque paire prévue. Relever le commit, la configuration du VPS, les requêtes et erreurs, le p95 par palier et le résultat de la vérification PostgreSQL. [Exécuteur k6 à cadence constante](https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/constant-arrival-rate/)

## Recette sur deux téléphones

Utiliser le domaine HTTPS sur deux téléphones physiques et un troisième navigateur pour le personnel. Préparer deux équipes, dont une partagée par les deux téléphones. Imprimer les QR de départ et d’énigme. Relever modèles, versions, réseau, poste et heure des essais.

| Manipulation | Résultat attendu |
| --- | --- |
| Scanner le QR de départ et inviter le deuxième téléphone. | Les deux téléphones affichent le même carnet et, au lancement, le premier défi attribué. |
| Scanner l’énigme et envoyer la bonne réponse ensemble. | Un seul indice s’ajoute et apparaît dans les deux carnets au prochain rafraîchissement. |
| Lancer un défi, passer un téléphone hors ligne puis revenir en 4G. | Le carnet retrouve le défi en cours et le poste reste occupé. |
| Interrompre la réception de la confirmation du boss puis renvoyer la même action. | La confirmation réapparaît. Un seul fragment est attribué et le poste se libère. |
| Valider une arrivée pendant que l’autre équipe joue encore. | Le boss final voit le classement provisoire et le carnet de l’équipe confirme l’arrivée. |
| Clôturer puis rouvrir les carnets et le classement sur les deux appareils. | Le classement final est visible et une nouvelle validation est refusée. |

Noter chaque résultat comme réussi ou à corriger, avec l’heure et les conditions de l’essai. Si un poste perd régulièrement la 4G, refaire le même essai à proximité avant de retenir son emplacement.
