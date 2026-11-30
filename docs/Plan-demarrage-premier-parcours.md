# Plan de mise en œuvre du premier parcours jouable

**Objectif**  
Faire jouer deux équipes sur une édition de démonstration. L’une utilise deux téléphones. Le parcours couvre le départ, une énigme QR, un défi de boss, la finale et la clôture.

**Architecture**  
Next.js App Router et TypeScript, PostgreSQL, Drizzle et `pg`. Les Route Handlers appellent les modules serveur Accès, Édition, Équipes, Progression et Classement. Les migrations SQL sont versionnées. Le cahier fonctionnel et la conception technique V1 dans `docs/` font foi. La maquette `docs/maquette.html` sert de référence pour les écrans.

**Périmètre de la démonstration**  
Une énigme et un défi obligatoires pour accéder à la finale. Deux équipes fictives, un boss, un boss final et un admin. Les comptes du personnel et les données de jeu sont créés par un script local. Le jeu complet utilisera les invitations Brevo et les écrans de configuration prévus au cahier des charges. Les secrets locaux et les données de démonstration restent propres à l’environnement de développement.

## 1. Démarrer l’application et la base locale

- [ ] Créer l’application à la racine avec TypeScript et App Router. Placer la page d’entrée sous `src/app/` et le code serveur sous `src/server/`. Ajouter une configuration Compose pour PostgreSQL local et un exemple de variables d’environnement.
- [ ] Préparer `src/server/db/` pour le pool PostgreSQL et le schéma Drizzle. Générer la première migration dans `drizzle/` pour les éditions, comptes, équipes, sessions, énigmes et postes. Ajouter les tables de résolution, tentative et arrivée dans les étapes qui les utilisent. Contraindre les relations de jeu à une même édition.
- [ ] Ajouter un script reproductible qui charge l’édition de démonstration et les rôles du personnel en local. Utiliser une base PostgreSQL distincte pour les tests d’intégration.
- [ ] Vérifier sur une base vierge que les migrations et le chargement des données aboutissent, puis que la page d’entrée affiche l’édition. Exécuter la compilation de production.

## 2. Créer une équipe et rejoindre son carnet

- [ ] Ajouter les modules `src/server/access/` et `src/server/teams/`. Le chef crée un compte par pseudo et mot de passe, puis une équipe dont le nom est unique pour l’édition. Utiliser Argon2id et une session révocable en base. Le lien d’invitation ouvre la bonne équipe et crée une session propre au coéquipier. Stocker l’identifiant de session dans un cookie HttpOnly et Secure sous HTTPS.
- [ ] Préparer l’accueil mobile avec le premier défi attribué, les compteurs et le carnet. Lancer l’édition depuis une commande réservée à l’admin. Les inscriptions de démonstration sont possibles en préparation. Le premier défi et les énigmes deviennent jouables au lancement.
- [ ] Vérifier avec deux sessions que le lien rattache le coéquipier à la bonne équipe et que le chef retrouve son équipe après reconnexion. Vérifier qu’une autre équipe ne peut lire le carnet et qu’un coéquipier se voit refuser les commandes réservées au chef.

## 3. Résoudre l’énigme et valider le défi

- [ ] Ajouter les commandes d’énigme et de défi dans `src/server/progress/`. Vérifier l’état de l’édition dans la transaction de validation. Utiliser une contrainte d’unicité par équipe et énigme. Une bonne réponse déjà enregistrée renvoie le même résultat. Le QR ouvre directement l’énigme depuis l’appareil photo du téléphone.
- [ ] Limiter chaque poste à une tentative active par index unique partiel. Vérifier l’affectation du boss. La réussite attribue le fragment et libère le poste dans la même transaction. Terminer sans réussite libère le poste pour une nouvelle tentative. Un renvoi sur la même tentative renvoie le résultat enregistré.
- [ ] Actualiser l’état privé toutes les cinq secondes environ lorsque l’onglet est visible. Actualiser aussi après une action confirmée et à la reconnexion. Renvoyer l’état sous `Cache-Control: no-store`. Si la confirmation réseau se perd, afficher « Validation à confirmer » et permettre le renvoi sur la même tentative.
- [ ] Tester via l’API avec des connexions PostgreSQL indépendantes. Deux bonnes réponses simultanées donnent une seule résolution visible sur les deux téléphones. Deux équipes qui sollicitent le même poste ne peuvent créer qu’une tentative active. Un renvoi après perte de confirmation conserve un seul fragment et le poste disponible. Une action d’un boss sur un autre poste est refusée.

## 4. Enregistrer l’arrivée et clôturer l’édition

- [ ] Débloquer la finale après l’énigme et le défi requis. Le boss final vérifie la progression et écoute la réponse à l’oral. Enregistrer au plus une arrivée par équipe et conserver l’ordre de validation.
- [ ] Ajouter la clôture dans `src/server/edition/` et le classement dans `src/server/standings/`. L’admin et le boss final peuvent clôturer indépendamment de l’arrivée. Les validations et la clôture se synchronisent sur la ligne de l’édition, avec un verrou partagé pour les validations et exclusif pour la clôture. Une confirmation d’une validation enregistrée reste possible après la clôture.
- [ ] Montrer le classement provisoire à l’admin et au boss final. À la clôture, afficher aux équipes les arrivées dans leur ordre de validation, puis les autres équipes selon leur total d’indices et de fragments. Accorder la même place à total égal.
- [ ] Tester le refus d’une arrivée incomplète, le renvoi d’une arrivée déjà enregistrée, la visibilité du classement et les deux ordres possibles entre une validation et la clôture. Vérifier le classement avec des ex æquo et sans arrivée.

## 5. Faire la recette sur le campus

- [ ] Sur deux téléphones, rejoindre une même équipe en scannant le QR imprimé, soumettre la bonne réponse en parallèle et retrouver le même carnet.
- [ ] En 4G, perdre la confirmation d’un défi puis réessayer. Recharger la page pendant un défi actif et retrouver l’écran correspondant.
- [ ] Valider l’arrivée d’une équipe pendant que la seconde joue encore, puis clôturer et contrôler le classement affiché aux joueurs.

Avant l’événement, les invitations Brevo, la configuration complète, la recette de charge sur le VPS et l’essai de restauration PostgreSQL suivent les critères de la conception technique V1.