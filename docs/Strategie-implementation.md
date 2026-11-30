# Stratégie d’implémentation

**La Piste de la Hyène · V1 · ESP Dakar**

La V1 avance en six lots. Chaque lot livre un résultat vérifiable sur la base d’une édition de démonstration. Le premier parcours complet sert de recette avant d’élargir la configuration et de préparer le jour J.

| Lot | Livrable | Critère de validation |
| --- | --- | --- |
| **1. Socle local** | Accueil Next.js, PostgreSQL, Drizzle et migration des éditions. | L’application compile, la migration s’applique en local et l’édition de démonstration est en préparation. **Ce socle est en place.** |
| **2. Accès, équipes et carnet** | Connexion du chef par pseudo, création d’équipe et invitation par QR. Les droits du personnel sont définis côté serveur et les comptes de test sont préparés localement. | Deux téléphones rejoignent la même équipe et ouvrent le même carnet. Un chef reconnecté retrouve son équipe. |
| **3. Énigmes QR et défis de boss** | Résolution d’énigme, tentative de défi, attribution de l’indice ou du fragment et actualisation de la progression. | Deux bonnes réponses simultanées ajoutent un seul indice. Après une perte de confirmation en 4G, le renvoi d’une validation donne un seul fragment. |
| **4. Finale, clôture et classement** | Déblocage de la finale, validation de l’arrivée, clôture et publication du classement. | Deux équipes jouent la démo de bout en bout. Le classement reste réservé aux rôles autorisés jusqu’à la clôture et une validation concurrente est traitée selon l’ordre d’enregistrement. |
| **5. Outils des organisateurs** | Configuration d’une édition, énigmes, plan et postes, attribution des premiers défis, invitations Brevo et pilotage. | L’admin prépare une édition depuis l’interface, imprime ses QR et invite le personnel. |
| **6. Préproduction et recette** | Déploiement Docker Compose sur le VPS via Dokploy, sauvegarde PostgreSQL hors VPS, tests de charge et répétition sur le campus. | On vérifie les paliers de 300 et 600 téléphones simulés, on restaure une sauvegarde et on répète le jeu en 4G avec les QR imprimés. |

## Rythme de travail

Pour chaque lot, une branche GitHub regroupe le code, les migrations et les tests associés. La pull request cible `main` et présente une recette courte. Les règles où deux actions peuvent se croiser sont vérifiées via l’API sur une base PostgreSQL de test.

Le [plan du premier parcours jouable](Plan-demarrage-premier-parcours.md) détaille la démonstration et les scénarios d’intégration. La conception technique V1 fixe les critères de préproduction.
