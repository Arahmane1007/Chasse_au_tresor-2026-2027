# Cahier des charges fonctionnel — Chasse au trésor du DGI

ESP Dakar · Intégrations départementales 2026–2027  
Option Informatique · Option Télécommunication et Réseau

## Concept et rôles

Une chasse hybride pour les premières années du DGI de l’ESP Dakar. Les équipes explorent le campus, coopèrent et utilisent une plateforme mobile pour suivre leur progression.

### Deux types d’étapes

Les QR codes cachés déclenchent des énigmes dont les réponses débloquent des indices de localisation. Les défis de boss débloquent des fragments du mot ou de la phrase à prononcer lors de la finale.

### Joueurs et chef de groupe

Seuls les étudiants de première année jouent. Les organisateurs composent des groupes mêlant les options Informatique et Télécommunication et Réseau. Le chef de groupe possède un compte et crée l’équipe. Les équipes jouent en autonomie.

### Boss et référent

Les anciens animent les défis. Chaque boss lance une tentative avec une équipe et en valide la réussite. Un référent reste disponible si une équipe a besoin d’aide.

### Boss final

Le boss final reçoit les équipes dans la chambre choisie pour l’édition. Il contrôle leur progression, écoute leur proposition et valide les arrivées réussies. Il peut clôturer la chasse.

### Administrateur

L’administrateur configure l’édition et attribue les premiers défis. Il peut consulter le classement provisoire et clôturer la chasse.

### Rythme de jeu

Toutes les étapes de jeu sont accessibles dès le lancement. L’organisation attribue un premier défi différent aux équipes pour répartir les départs. Ensuite, chacune avance à son rythme, dans l’ordre de son choix.

## Départ et exploration

Le QR de départ donne accès au site. Le nom d’équipe est unique pour l’édition et permet aux boss et à l’admin de retrouver l’équipe.

### Créer ou rejoindre une équipe

Le chef scanne le QR de départ, s’authentifie avec un pseudo et un mot de passe, puis crée l’équipe. La plateforme affiche un QR et un lien d’invitation. Les coéquipiers rejoignent directement l’équipe depuis leur téléphone, sans formulaire ni approbation manuelle. Le nom de l’équipe est renseigné automatiquement. Le chef peut se reconnecter sur un autre appareil. En cas d’oubli du mot de passe, un organisateur peut réinitialiser son accès après vérification de son identité.

### Accueil

Chaque membre retrouve le premier défi attribué et l’accès à sa position sur la carte. Deux compteurs indiquent les énigmes QR résolues et les boss validés. L’accueil indique quand les conditions de la finale sont remplies.

### Carte et liste

Les deux vues affichent les emplacements des boss, leur disponibilité et les défis déjà validés pour l’équipe. Les cachettes des QR codes et la chambre finale se découvrent sur le terrain grâce au jeu.

### Résoudre une énigme QR

Un membre scanne un QR caché avec l’appareil photo du téléphone. Le lien ouvre l’énigme, qui demande de réfléchir tout en restant accessible. Une réponse acceptée ajoute l’indice de localisation au carnet de l’équipe.

### Carnet partagé

Le carnet rassemble les indices de localisation et les fragments de phrase. Chaque membre admis peut scanner, soumettre une réponse et consulter la même progression. Un coéquipier peut reprendre sur son téléphone si celui du chef devient indisponible.

### Une validation par équipe et par étape

Un nouveau scan ou une autre bonne réponse à une énigme déjà résolue conserve le même indice et le même compteur.

## Défis et finale

Un boss gère une seule équipe à la fois. La disponibilité affichée aux joueurs suit automatiquement le lancement et la fin de la tentative.

### Lancer le défi

Quand une équipe arrive, le boss la sélectionne par son nom et choisit « Lancer le défi ». Son statut passe à « En défi » sur la carte et dans la liste.

### Valider le défi

Quand l’équipe réussit, le boss choisit « Valider ». Il communique le fragment à l’oral et la plateforme l’ajoute au carnet partagé. Le statut du boss repasse à « Disponible ».

### Gérer une nouvelle tentative

Le boss décide si l’équipe peut rejouer immédiatement, attendre ou revenir plus tard. En cas de reprise immédiate, le défi reste ouvert. Si le boss libère le poste, il choisit « Terminer sans valider » et redevient disponible. L’équipe pourra retenter le défi.

### Présenter le mot ou la phrase

L’équipe utilise ses indices de localisation pour trouver la chambre et assemble ses fragments. Le boss final sélectionne l’équipe, vérifie que les éléments requis ont été collectés et écoute la réponse à l’oral.

### Enregistrer l’arrivée

Si la réponse est correcte et la progression requise est atteinte, le boss final choisit « Valider l’arrivée ». La plateforme enregistre l’heure de validation pour déterminer l’ordre des arrivées réussies.

### Clôture de la partie

L’admin ou le boss final peut décider de clôturer la chasse dès la première arrivée validée ou laisser d’autres équipes poursuivre. La validation d’une arrivée et la clôture sont deux actions distinctes.

## Configuration et classement

L’espace organisateur fonctionne comme un formulaire de quiz. L’édition se construit en ajoutant les énigmes et les boss nécessaires.

### Ajouter une énigme

Renseigner la cachette, le texte de l’énigme, les réponses acceptées et l’indice de localisation. La plateforme génère le QR correspondant, à imprimer et à placer sur le campus.

### Ajouter un boss

Renseigner son nom, son emplacement sur la carte, le défi et le fragment à débloquer. La liste des boss et celle des énigmes déterminent les compteurs affichés.

### Configurer la finale et le départ

Renseigner la chambre finale, le mot ou la phrase attendue, l’ordre des fragments et les étapes requises. La plateforme fournit le QR commun de départ et permet d’attribuer un premier défi à chaque équipe.

### Consulter puis publier le classement

Pendant la chasse, seuls l’admin et le boss final peuvent consulter le classement provisoire. L’un ou l’autre déclenche la clôture et confirme l’action. Les validations s’arrêtent et le classement final devient visible pour toutes les équipes.

### Calculer les places à la clôture

Les équipes qui ont réussi la finale apparaissent en tête, dans l’ordre de validation. Les autres sont classées par nombre décroissant d’indices récoltés. Chaque indice de QR et chaque fragment de boss obtenu compte une fois. À égalité d’indices, les équipes sont ex æquo. Si aucune équipe n’a terminé, le nombre d’indices détermine tout le classement.

### Paramètres à renseigner pour cette édition

Effectifs et composition des équipes, nombre de boss et de QR cachés, emplacements, chambre finale, énigmes, défis, indices et réponse finale.

## Scénarios de recette

Ces essais permettent de vérifier le déroulement de la chasse avec les rôles et les écrans prévus pour le jour J.

### Départ sur plusieurs téléphones

Le chef s’authentifie et crée une équipe depuis le QR de départ. Un coéquipier scanne le QR d’invitation et rejoint directement la bonne équipe. Les deux téléphones affichent le premier défi attribué. Le nom de l’équipe est unique dans l’édition et le chef retrouve son équipe après reconnexion sur un autre téléphone.

### Indice partagé après un scan

Un membre ouvre une énigme depuis un QR caché. Une réponse acceptée met à jour le carnet sur les deux téléphones. Un second scan ou une nouvelle réponse correcte ne fait pas monter le compteur.

### Défi occupé, puis disponible

Le boss lance un défi avec une équipe. Les autres équipes voient « En défi ». Un essai immédiat conserve ce statut. Terminer sans validation libère le poste. Une réussite libère le poste et ajoute le fragment une seule fois.

### Finale et confidentialité du classement

L’équipe complète sa progression et dit la bonne phrase. Le boss final valide son arrivée. Avant la clôture, l’admin et le boss final voient le classement provisoire, tandis que les équipes voient leur propre progression.

### Clôture avec des équipes encore en jeu

Le boss final ou l’admin clôture et confirme. Le classement devient visible pour toutes les équipes. Les arrivées validées sont suivies des équipes classées par nombre d’indices, avec égalités conservées. Tester aussi une clôture sans arrivée validée.

### Réutilisation pour une autre édition

Renseigner une autre chambre et un autre mot, modifier une énigme et changer le nombre d’étapes. Vérifier que les QR, la carte, les compteurs et les conditions de finale suivent la configuration de l’édition.

## Direction visuelle du cahier fonctionnel

La planche d’origine utilise des pictogrammes façon tampons de carte. La boussole et la clé illustrent le parcours et la finale. Le terminal et le motif QR illustrent la configuration, le départ et les énigmes. L’antenne et les nœuds reliés représentent les télécommunications, le réseau et la progression partagée. La palette combine crème, sable, vert profond, bleu ardoise et terre cuite. Ces pictogrammes appartiennent au cahier fonctionnel et servent de référence visuelle pour le projet.
