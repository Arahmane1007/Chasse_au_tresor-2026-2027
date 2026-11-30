# La Piste de la Hyène

## Conception technique de la V1

*ESP Dakar — Département Génie Informatique*

*Promotion 2026–2027 \| 30 novembre 2026*

Ce document fixe les choix d’architecture validés pour la chasse au trésor et propose un modèle de données, des règles de transition et les critères de recette du premier parcours jouable.

# 1\. Architecture validée

L’application web est un monolithe modulaire Next.js full stack avec App Router et TypeScript. Les pages chargent leurs données via les modules serveur. Les Route Handlers exposent les opérations utilisées par le navigateur et délèguent les règles du jeu à ces mêmes modules.

**Organisation du serveur** — Accès, Édition, Équipes, Progression et Classement. PostgreSQL centralise les sessions et le jeu. Drizzle et pg gèrent l’accès à la base, les transactions et les migrations SQL versionnées.

**Déploiement** — Docker Compose sur le VPS avec Dokploy. Traefik publie Next.js en HTTPS. PostgreSQL utilise un réseau privé et un volume persistant. Les secrets et la clé Brevo sont configurés côté serveur.

**Messagerie** — Brevo envoie les invitations du personnel. Un lien expirant à usage unique sert à activer le compte. L’admin peut relancer un envoi en échec. Les validations en jeu sont indépendantes de Brevo.

**Périmètre KISS** — Pas de NestJS, de Redis, de WebSocket ni de S3 applicatif pour la V1. Le plan et les stickers optimisés sont livrés avec l’application. Les repères du campus sont stockés en base et les QR sont générés à la demande.

**Hypothèses de dimensionnement — Une édition active à la fois, un seul client web et une cible de 300 téléphones actifs au pic, à recalibrer selon les inscriptions. Le palier de 600 téléphones sert à mesurer la marge sur le VPS cible.**

# 2\. Modèle de données proposé

**Édition** — Porte l’état de la chasse, sa configuration et les paramètres de la finale. Les équipes, énigmes et postes sont rattachés à une édition. Les associations et les validations doivent référencer la même édition.

**Comptes, sessions et invitations — Un compte de chef utilise un pseudo unique et un mot de passe, avec réinitialisation par l’admin. Le personnel active son accès par lien Brevo expirant à usage unique. Un coéquipier rejoint par QR et reçoit sa propre session rattachée à l’équipe. Un module Next.js commun gère les sessions révocables en PostgreSQL. Le navigateur conserve un identifiant de session aléatoire dans un cookie Secure et HttpOnly. Les mots de passe sont hachés avec Argon2id via @node-rs/argon2.**

**Équipe et poste** — L’équipe référence son chef et son premier poste attribué. Un poste représente un défi, son repère sur le plan et le boss affecté. Le serveur vérifie le rôle et l’affectation pour chaque commande du personnel.

**Énigme et résolution** — L’énigme contient sa référence QR, l’énoncé, la réponse attendue et l’indice à révéler. Une résolution réussie est unique par couple équipe–énigme.

**Tentative de défi et arrivée** — Une tentative relie une équipe à un poste et conserve son état et ses horodatages. Un index unique partiel limite chaque poste à une tentative active. Une réussite est unique par couple équipe–poste et donne droit au fragment. Une arrivée est unique par équipe.

**Carnet et classement** — Le carnet se déduit des résolutions et des réussites. Le classement se calcule à partir des arrivées et des validations. Les arrivées validées passent en premier, selon leur ordre de validation. Les autres équipes sont classées par total d’indices QR et de fragments, avec ex æquo en cas d’égalité.

# 3\. Transitions et cohérence

**Édition** — Préparation → En cours → Clôturée. Le lancement ouvre les énigmes QR et rend visibles les premiers défis attribués. L’admin ou le boss final peut clôturer l’édition indépendamment de toute validation d’arrivée. La clôture rend le classement public et bloque les nouvelles validations.

**Défi** — Disponible → En défi → Disponible. Réussir le défi enregistre le résultat et libère le poste dans la même transaction. Terminer sans réussite libère aussi le poste et permet une nouvelle tentative. Le poste est occupé tant qu’une tentative active existe.

**Finale** — Elle se débloque quand l’équipe a obtenu les indices et fragments requis. Après vérification de la progression et de la phrase à l’oral, le boss final valide l’arrivée.

**Clôture concurrente** — Les validations prennent un verrou partagé sur la ligne de l’édition et vérifient son état dans leur transaction. La clôture prend un verrou exclusif sur cette ligne. Une validation déjà enregistrée peut être confirmée lors d’un renvoi même après la clôture, sans nouvelle écriture de progression.

**Reprise 4G** — Si la réponse serveur se perd, l’interface affiche « Validation à confirmer ». Le boss réessaie sur la même tentative et le serveur retrouve le résultat enregistré. Pour un QR, l’unicité de la résolution protège aussi contre deux bonnes réponses simultanées.

# 4\. Actualisation et exploitation

Le navigateur lit un état JSON léger toutes les cinq secondes environ pendant le jeu, uniquement si l’onglet est visible, et immédiatement après une action confirmée ou à la reconnexion. Les réponses de jeu privées utilisent no-store. Les fichiers statiques versionnés peuvent être mis en cache par le navigateur.

Sur le VPS, conserver des journaux qui permettent de retrouver une validation sans exposer les jetons ni les mots de passe. Appliquer les migrations avant l’ouverture du jeu. Dokploy sauvegarde PostgreSQL vers un bucket privé compatible S3 hors VPS, avec des identifiants limités à ce bucket. Réutiliser un bucket existant ou choisir Cloudflare R2. Sauvegarder chaque jour, puis toutes les cinq minutes pendant la chasse si l’export et le transfert tiennent dans cet intervalle. Avant l’événement, restaurer une sauvegarde dans une base de test et vérifier les équipes, les carnets et le classement.

# 5\. Premier parcours jouable et recette

Le premier parcours relie deux téléphones d’une même équipe, une énigme QR, un défi de boss, une finale et la clôture. Les tests d’intégration utilisent une vraie base PostgreSQL de test. Une répétition sur le campus confirme ensuite les parcours sur les téléphones en 4G.

**Réponse simultanée** — Envoyer la bonne réponse depuis deux téléphones. Les deux sessions retrouvent le même carnet et une seule résolution est enregistrée.

**Confirmation perdue** — Couper la connexion après l’enregistrement de la réussite d’un défi. Le renvoi confirme cette réussite, le carnet contient un seul fragment et le poste est disponible.

**Clôture simultanée** — Tenter une validation pendant la clôture. Le classement inclut les validations enregistrées avant la clôture effective. Toute nouvelle validation après celle-ci est refusée.

**Contrôles complémentaires** — Vérifier qu’un boss ne peut agir que sur son poste, qu’une équipe incomplète ne peut pas valider son arrivée, et que le classement provisoire est visible uniquement par l’admin et le boss final.

# 6\. Recette de charge

Sur une préproduction équivalente au VPS cible, simuler avec k6 un pic au lancement, puis un palier de 60 lectures par seconde avec des validations concurrentes et un palier de 120 lectures par seconde pour mesurer la marge. Ces paliers correspondent aux moyennes de 300 et 600 téléphones actifs, avec un rafraîchissement toutes les cinq secondes, hors scans et écritures. La cible initiale est de servir 95 % des lectures en moins de 500 ms et de ne perdre ni dupliquer aucune validation dans les scénarios de concurrence. La fluidité en 4G se vérifie sur le campus.

## Références techniques

[Next.js — Auto-hébergement](https://nextjs.org/docs/app/guides/self-hosting)  
[PostgreSQL — Verrous explicites](https://www.postgresql.org/docs/current/explicit-locking.html)  
[PostgreSQL — Index partiels](https://www.postgresql.org/docs/current/indexes-partial.html)  
[Brevo — E-mails transactionnels](https://developers.brevo.com/docs/send-a-transactional-email)  
[Dokploy — Sauvegardes de bases de données](https://docs.dokploy.com/docs/core/databases/backups)  
