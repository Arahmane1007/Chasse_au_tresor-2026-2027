# Cahier des charges technique — Chasse au trésor du DGI

ESP Dakar · Intégrations départementales 2026–2027  
Document de travail · 30 novembre 2026

## Architecture proposée

Nouvelle application web conçue pour les téléphones en 4G. Un backend gère les sessions, les droits et les règles du jeu. Une base transactionnelle centralise la progression, les tentatives et le classement. PostgreSQL est la base proposée. Le framework du backend, le frontend, l’hébergement et le service d’envoi d’e-mails restent à choisir.

Le navigateur charge l’état du jeu à l’ouverture et à la reconnexion, puis l’actualise périodiquement quand la page est visible. Après une action, il affiche le résultat confirmé par le serveur. Si la confirmation manque, il indique « Validation à confirmer » et permet de réessayer.

## Accès et préparation de l’édition

- Le chef crée un compte avec un pseudo unique et un mot de passe, puis crée son équipe. Il retrouve son équipe en se reconnectant sur un autre téléphone. Un organisateur peut réinitialiser l’accès après vérification de son identité.
- Les coéquipiers rejoignent directement l’équipe avec son QR ou son lien d’invitation. Le nom de l’équipe s’affiche automatiquement. Chaque navigateur dispose de sa propre session, avec accès au même carnet.
- L’admin invite les boss et le boss final par e-mail. L’invitation à usage unique permet de définir un mot de passe. Chaque boss accède au défi qui lui est attribué et utilise la 4G de son téléphone.
- L’espace admin comporte quatre onglets. **Édition** configure les énigmes, la carte et la finale, et permet de prévisualiser et d’imprimer le QR de départ et les QR d’énigmes. **Équipes** gère les inscriptions, le premier défi et la récupération des accès des chefs. **Boss** gère les affectations, les invitations et leur activation. **Pilotage** affiche la préparation, la progression, la disponibilité des postes et le classement provisoire. L’admin y lance ou clôture la chasse.
- Les équipes peuvent s’inscrire avant le lancement. L’admin attribue un premier défi à chacune pour répartir les départs. Au lancement, les défis attribués s’affichent et les QR cachés deviennent jouables. L’admin peut prendre en charge les équipes retardataires. Après le premier défi, chaque équipe choisit la suite de son parcours.

## Progression, défis et finale

- Une énigme QR résolue ajoute une seule fois son indice de localisation au carnet de l’équipe. La base garantit l’unicité de la validation par équipe et par énigme.
- Un boss gère une seule équipe à la fois. Dès qu’il lance un défi, son poste devient « En défi » et les téléphones de l’équipe affichent l’écran dédié. À la réussite, l’attribution unique du fragment et le retour du poste à « Disponible » sont enregistrés dans la même transaction. Une tentative terminée sans réussite libère le poste et permet à l’équipe de revenir.
- Quand les étapes requises sont validées, les joueurs voient « Finale débloquée » et retrouvent leurs indices et fragments. Le boss final vérifie la progression et écoute la phrase à l’oral. Le serveur n’enregistre qu’une arrivée par équipe.
- L’admin ou le boss final peut clôturer l’édition indépendamment de la validation d’une arrivée. La clôture arrête les nouvelles validations et publie le classement. Les équipes arrivées sont classées selon l’ordre des validations. Les suivantes sont classées par nombre d’indices et de fragments, avec ex æquo en cas d’égalité.

## Tests indispensables

### Intégration automatisée

Les tests passent par l’API avec une base de test isolée utilisant le même moteur que la production. Avec un backend Python, la suite est exécutée avec Pytest.

| Scénario | Critère de réussite |
| --- | --- |
| Accès et rôles | Le QR d’invitation rattache un coéquipier à la bonne équipe. Les commandes du chef exigent son authentification. Un boss ne peut valider que son propre défi. |
| Deux bonnes réponses simultanées | Deux sessions de la même équipe envoient leurs réponses en parallèle, via des connexions indépendantes à la base. Une seule validation est enregistrée. Le compteur augmente une fois et les deux sessions retrouvent le même carnet. |
| Renvoi d’une validation de boss | Le premier envoi est enregistré mais le client perd sa confirmation. Le renvoi de la même validation retrouve le résultat enregistré. Le carnet contient un seul fragment et le poste est disponible. |
| Finale et clôture | Une équipe incomplète est refusée. Une arrivée réussie n’est enregistrée qu’une fois. Le classement provisoire est réservé à l’admin et au boss final. À la clôture, le classement devient public et le serveur refuse toute nouvelle validation. |

### Recette sur le campus

Faire une répétition avec deux équipes, dont une utilisant au moins deux téléphones, et les boss à leurs postes avec leur propre 4G. Vérifier le scan des QR imprimés, l’envoi simultané de deux réponses, la reprise après une coupure lors d’une validation de boss et l’enregistrement d’une arrivée pendant que l’autre équipe joue encore. Vérifier aussi l’affichage de l’écran « Défi en cours » après reconnexion et la publication du classement à la clôture.

En cas d’échecs répétés à un poste, déplacer le point de validation vers un emplacement proche correctement couvert et refaire l’essai.
