# Tablo — Cahier de tests manuels

Version recette de la tranche 0 à 7 (US 1.1 à 5.2). Chaque cas se joue dans un navigateur, sur la pile locale décrite au chapitre 0. Cocher la colonne **Statut** (`☐` à faire, `✔` conforme, `✘` anomalie, `⊘` non applicable) et noter le numéro de fiche d'anomalie (annexe C).

> Les libellés d'interface entre guillemets sont ceux de l'application au moment de la livraison. Un libellé légèrement différent n'est pas une anomalie ; un comportement différent du résultat attendu en est une.

## Sommaire

| Chap. | Sujet | US |
| :-- | :-- | :-- |
| 0 | Environnement, pile locale, jeux de données | — |
| 1 | Parcours de fumée (20 min) | toutes |
| A | Accès et pages inconnues | — |
| B | Création de tournoi et accès juge-arbitre | 1.1 |
| C | Réglages et QR codes des tables | 1.1, 1.2 |
| D | Joueurs et inscriptions | 1.3 |
| E | Import des inscriptions (CSV, export de formulaire) | 1.3 |
| F | Paramétrage des tableaux | 2.1 |
| G | Poules : génération, ajustement, classement | 2.2, 2.3 |
| H | Salle : file d'appel, affectation, conflits | 3.1, 3.2 |
| I | Feuilles de match | 3.2 |
| J | Saisie du score sur mobile | 4.1 |
| K | Validation, rejet, correction par le juge-arbitre | 4.2 |
| L | Écran live | 5.1 |
| M | Phase finale : barrages, exemptions, tableau intégral, cascade | 2.4, 4.2 |
| N | Classements et exports CSV / PDF | 5.2 |
| O | Transverse : temps réel, résilience, sécurité, accessibilité, responsive | — |
| Annexes | A. Données · B. Commandes API · C. Fiche d'anomalie · D. Synthèse | — |

---

## 0. Environnement

### 0.1 Pile locale (sans Docker)

Dossier `C:\Users\damro\tablo-local` (hors dépôt) :

| Fichier | Rôle |
| :-- | :-- |
| `start-db.cmd` | Base PostgreSQL embarquée (PGlite), données persistées dans `data\` |
| `start-api.cmd` | API Tablo + application web sur le port 3111 |
| `LISEZ-MOI.txt` | Mémo |

1. Lancer `start-db.cmd`, attendre `PGlite pret…`, puis lancer `start-api.cmd`, attendre `Server listening`.
2. Application : **http://localhost:3111**. Santé : http://localhost:3111/api/health → `{"status":"ok","isDatabaseReachable":true}`.
3. Autre poste ou téléphone sur le même réseau : `http://<adresse IPv4 du PC>:3111` (`ipconfig`, par ex. `http://192.168.1.22:3111`). Autoriser Node.js dans le pare-feu Windows (réseau privé).
4. **Remise à zéro** : arrêter les deux fenêtres, supprimer `C:\Users\damro\tablo-local\data`, relancer.
5. Redémarrage de l'API seule : fermer `start-api.cmd` puis le relancer ; les données persistent.

Limite connue de la pile : PGlite n'accepte qu'une connexion, le pool de l'API est donc limité à 1. Les temps de réponse sont représentatifs de la logique, pas d'un PostgreSQL dimensionné.

### 0.2 Postes nécessaires

| Poste | Usage |
| :-- | :-- |
| P1 — PC, Chrome ou Edge | Juge-arbitre (`/t/<id>/admin`) |
| P2 — second onglet ou second navigateur | Second juge-arbitre / autre session |
| P3 — smartphone (Wi-Fi du même réseau) | Joueur à une table (`/t/<id>/table/<n>`, QR code) |
| P4 — grand écran ou fenêtre 1920×1080 | Écran live (`/t/<id>/live`) |
| Outils | Outils de développement du navigateur (réseau hors ligne, émulation mobile), Excel/LibreOffice, lecteur PDF, Git Bash ou PowerShell pour `curl` |

### 0.3 Conventions de ce cahier

* `<id>` : identifiant du tournoi (UUID dans l'URL après `/t/`).
* PIN de recette : **2468**. Mot de passe de la base : sans objet.
* « Score gagnant 3-0 » = trois manches `11-5`, `11-5`, `11-5` (le joueur 1 gagne) ; « score perdant 0-3 » = les mêmes manches inversées `5-11`.
* « Joueur 1 / joueur 2 » = l'ordre d'affichage du match.
* Les jeux de données sont dans `recette/jeux-de-donnees/` (annexe A).

### 0.4 Tournoi de recette

Créé au chapitre B : nom **Recette Open**, date du jour, **6 tables**, politique **illimitée**, mode de saisie **HYBRID**, PIN **2468**. Les chapitres suivants s'enchaînent sur ce tournoi sauf mention contraire. Pour un chapitre qui exige un état différent, créer un second tournoi.

---

## 1. Parcours de fumée (à rejouer à chaque livraison)

Objectif : vérifier en 20 minutes que la chaîne complète fonctionne. Données : `01-joueurs-08-seniors.csv`.

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| S-01 | Créer le tournoi de recette (0.4). | Arrivée sur la Salle : 6 tables « Libre », « 0 / 6 » matchs. | ☐ |
| S-02 | Tableaux → Créer un tableau « Seniors M », format **Poules puis tableau**, 3 manches gagnantes, 11 points, poules de 4, 2 qualifiés, consolante, tableau intégral du principal. | Tableau créé en `Brouillon`. | ☐ |
| S-03 | Joueurs → Importer un CSV `01-joueurs-08-seniors.csv`. | 8 joueurs créés et inscrits à « Seniors M ». | ☐ |
| S-04 | Ouvrir le tableau → Générer les poules → Valider les poules. | 2 poules de 4 (A : Martin, Thomas, Robert, Durand ; B : Bernard, Dubois, Richard, Petit), 12 matchs `PRêt`, tableau `Actif`. | ☐ |
| S-05 | Ouvrir `/t/<id>/live` sur P4. | 6 tables libres, onglets Tables / Poules / Tableaux. | ☐ |
| S-06 | Salle → Affecter le match 1 à la Table 1. | Table 1 « En cours », la file perd un match ; P4 affiche le match **sans recharger**. | ☐ |
| S-07 | P3 : scanner (ou ouvrir) `/t/<id>/table/1`, saisir 11-5, 11-5, 11-5, envoyer. | « Score transmis, en attente de validation ». | ☐ |
| S-08 | Salle : la ligne apparaît dans « À valider » ; cliquer Valider. | Table 1 libre, match dans « Derniers résultats », compteur « 1 / 12 ». | ☐ |
| S-09 | Jouer les 11 autres matchs (saisie directe : clic sur la table → saisie du score → valider). Le mieux classé gagne chaque match 3-0. | Toutes les poules terminées. | ☐ |
| S-10 | Détail du tableau → Phase finale → Générer le tableau final. | Principal à 4 engagés (2 demi-finales, finale, match pour la 3e place) et consolante à 4. | ☐ |
| S-11 | Jouer toutes les demi-finales, finales et matchs pour la 3e place. | Classement final du principal : 4 places uniques ; la consolante est classée. | ☐ |
| S-12 | Classements → Tout exporter en PDF et en CSV. | Deux fichiers téléchargés, lisibles. | ☐ |

---

## A. Accès et pages inconnues

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| A-01 | Ouvrir `http://localhost:3111/`. | Page d'accueil / création de tournoi. | ☐ |
| A-02 | Ouvrir `http://localhost:3111/api/health`. | `{"status":"ok","isDatabaseReachable":true}`. | ☐ |
| A-03 | Ouvrir `http://<IP du PC>:3111/` depuis le téléphone. | Même page que A-01. | ☐ |
| A-04 | Ouvrir `/n-importe-quoi`. | « Page introuvable » avec lien « Aller à l'accueil ». | ☐ |
| A-05 | Ouvrir `/t/abc/live`, `/t/abc/admin`, `/t/abc/table/1`. | « Page introuvable » (identifiant invalide). | ☐ |
| A-06 | Ouvrir `/t/01a24ac5-86ed-72e7-b75f-aedd0952d249/live` (UUID v7 valide mais inexistant). | Page « Tournoi introuvable » / introuvable, pas d'écran blanc. | ☐ |
| A-07 | Sur un tournoi existant, ouvrir `/t/<id>/table/0`, `/table/abc`, `/table/99`. | Page introuvable pour les trois (99 : table inexistante). | ☐ |
| A-08 | Sur un tournoi existant, ouvrir `/t/<id>/match/abc` puis `/t/<id>/match/<uuid inexistant>`. | Page introuvable / match introuvable, sans erreur technique affichée. | ☐ |
| A-09 | Recharger (F5) sur chaque URL profonde (`/t/<id>/admin/joueurs`, `/live`, `/table/1`). | La page se recharge sur la même vue (pas de 404 du serveur). | ☐ |
| A-10 | Bouton « précédent » / « suivant » du navigateur dans l'espace admin. | Navigation cohérente, pas de page blanche. | ☐ |

---

## B. Création de tournoi et accès juge-arbitre (US 1.1)

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| B-01 | Page d'accueil → « Créer un tournoi » : nom « Recette Open », date du jour, 6 tables, politique illimitée, mode HYBRID, PIN 2468. Valider. | Arrivée dans l'espace juge-arbitre (Salle) ; l'en-tête affiche le nom, la date et « 6 tables » ; 6 tables « Libre ». | ☐ |
| B-02 | Formulaire vide → Créer. | Messages d'erreur par champ ; le focus va sur le premier champ invalide ; aucun tournoi créé. | ☐ |
| B-03 | Nom de 121 caractères. | Erreur « nom trop long » (limite 120). | ☐ |
| B-04 | Date vide ou invalide (31/02). | Erreur de date. | ☐ |
| B-05 | Nombre de tables 0, puis 65, puis 1, puis 64. | 0 et 65 refusés ; 1 et 64 acceptés (créer un tournoi jetable). | ☐ |
| B-06 | PIN de 3 caractères ; PIN de 65 caractères ; PIN de 4 caractères. | Les deux premiers refusés ; 4 accepté. | ☐ |
| B-07 | Politique « Maximum N » avec N = 0, puis N = 2. | 0 refusé, 2 accepté. | ☐ |
| B-08 | Créer un tournoi avec chacun des modes de saisie : QR code, Papier, Hybride. | Chaque mode est enregistré et affiché dans Réglages. | ☐ |
| B-09 | Ouvrir `/t/<id>/admin` dans une fenêtre privée (aucune session). | Redirection vers la page de connexion (« Espace juge-arbitre »). | ☐ |
| B-10 | Se connecter avec un PIN erroné. | Message d'erreur de PIN ; pas d'accès. | ☐ |
| B-11 | Se connecter avec 2468. | Accès à la Salle. | ☐ |
| B-12 | 11 PIN erronés en moins d'une minute. | À partir de la 11e tentative : message « trop de tentatives » (HTTP 429) ; réessayer après 1 minute fonctionne. | ☐ |
| B-13 | « Se déconnecter », puis bouton « précédent ». | Retour à la connexion ; l'espace admin n'est plus accessible sans PIN. | ☐ |
| B-14 | Dans les outils de développement, `sessionStorage['tablo.referee-session']` : mettre `expiresAt` dans le passé, recharger. | Redirection vers la connexion. | ☐ |
| B-15 | Copier la session du tournoi A dans `sessionStorage` puis ouvrir `/t/<id du tournoi B>/admin`. | Refus / connexion demandée (un jeton n'ouvre pas un autre tournoi). | ☐ |
| B-16 | Annexe B, commande B-API-1 : appeler une route admin sans jeton. | HTTP 401 `UNAUTHORIZED`. | ☐ |
| B-17 | Créer 21 tournois en moins d'une minute (script annexe B). | Au-delà de 20 : HTTP 429. | ☐ |
| B-18 | Le PIN n'apparaît nulle part (réglages, réponses réseau, stockage). | Aucune trace du PIN en clair ; seul un jeton est stocké en session. | ☐ |

---

## C. Réglages et QR codes des tables (US 1.1, 1.2)

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| C-01 | Réglages. | Récapitulatif : nom, date, tables, politique multi-tableaux, mode de saisie. | ☐ |
| C-02 | Saisir comme URL publique `http://192.168.1.22:3111` (votre IP) → « Enregistrer l'URL ». | Enregistrée ; confirmation. | ☐ |
| C-03 | Saisir une URL invalide (`pas une url`, `ftp://x`). | Erreur de validation, rien d'enregistré. | ☐ |
| C-04 | « Rétablir l'URL par défaut ». | L'URL par défaut (adresse du navigateur) est restaurée. | ☐ |
| C-05 | « Imprimer les QR codes des tables ». | Une étiquette par table (6) : « TABLE n », QR code, URL lisible. | ☐ |
| C-06 | Aperçu avant impression (Ctrl+P). | Mise en page A4, plusieurs étiquettes par page, thème clair forcé, boutons de navigation masqués. | ☐ |
| C-07 | Scanner le QR de la table 3 avec le téléphone (URL publique = IP du PC). | Ouvre `/t/<id>/table/3` : écran « En attente d'un match », « Table 3 libre ». | ☐ |
| C-08 | Sans URL publique enregistrée, vérifier l'URL encodée dans le QR (lire avec un lecteur de QR). | Adresse du navigateur du juge-arbitre (`http://localhost:3111/...` si ouvert en local : inutilisable depuis un téléphone, d'où C-02). | ☐ |
| C-09 | Tournoi à 64 tables : page QR. | 64 étiquettes générées sans blocage notable. | ☐ |

---

## D. Joueurs et inscriptions (US 1.3)

Précondition : tournoi de recette ; créer au préalable les tableaux « Seniors M » (cf. S-02) et « Loisirs » (poules puis tableau, poules de 3, 1 qualifié).

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| D-01 | Joueurs, tournoi vide. | Message « Aucun joueur », actions « Ajouter un joueur » et « Importer un CSV ». | ☐ |
| D-02 | Ajouter « Dupont », « Éric », niveau 1200. | Joueur listé en `Présent` ; le compteur dans la navigation passe à 1. | ☐ |
| D-03 | Ajouter un joueur sans nom, puis sans prénom. | Erreurs de champ, rien créé. | ☐ |
| D-04 | Niveau vide ; niveau négatif ; niveau « abc » ; niveau 12,5. | Vide → niveau 0 par défaut ; les valeurs invalides sont refusées. | ☐ |
| D-05 | Nom ou prénom de 81 caractères. | Refusé (limite 80). | ☐ |
| D-06 | Ajouter à la main un second « Dupont Éric ». | Autorisé (doublon toléré à la saisie manuelle). | ☐ |
| D-07 | Modifier un joueur (nom, niveau). | Modifications visibles dans la liste. | ☐ |
| D-08 | Rechercher `eric`, puis `ERIC`, puis `dup`. | Recherche insensible à la casse et aux accents ; « Aucun joueur ne correspond à cette recherche » si vide. | ☐ |
| D-09 | Filtrer par statut (`Présent`, `Absent`, `Forfait`). | La liste suit le filtre. | ☐ |
| D-10 | Inscrire un joueur à « Seniors M » (dialogue des inscriptions), puis le désinscrire. | Inscription / désinscription prises en compte ; compteur d'inscrits du tableau à jour. | ☐ |
| D-11 | Le même joueur à « Seniors M » et « Loisirs » (politique illimitée). | Autorisé. | ☐ |
| D-12 | Politique « Maximum N = 1 » (nouveau tournoi) : inscrire un joueur à 2 tableaux. | Avertissement de dépassement ; bouton « Forcer l'inscription » ; la force passe outre. | ☐ |
| D-13 | Politique « Groupes exclusifs » : 2 tableaux du même groupe exclusif, inscrire un joueur aux deux. | Incompatibilité signalée ; forçable. | ☐ |
| D-14 | Passer un joueur `Absent`. | Statut mis à jour ; aucune conséquence sur les matchs ; il est exclu d'une future génération de poules. | ☐ |
| D-15 | Passer un joueur `Forfait` sans tableau actif. | Statut mis à jour ; « 0 match attribué par forfait ». | ☐ |
| D-16 | Supprimer un joueur non engagé (confirmation). | Joueur supprimé, compteur mis à jour. | ☐ |
| D-17 | Tenter de supprimer un joueur inscrit à un tableau `Actif`. | Refus avec message explicite. | ☐ |
| D-18 | Inscription à un tableau `Actif` (poules validées). | Refusée (inscriptions modifiables seulement en `Brouillon`). | ☐ |
| D-19 | Modifier une inscription sur un tableau dont les poules sont générées (`Brouillon`). | Les poules générées sont supprimées, avec avertissement ; à régénérer. | ☐ |
| D-20 | Nom contenant `<script>alert(1)</script>` et `O'Brien & fils "test"`. | Affichés tels quels, aucun script exécuté. | ☐ |

---

## E. Import des inscriptions : CSV et export de formulaire (US 1.3)

Précondition : les tableaux nécessaires existent en `Brouillon` (créer « Seniors M », « Open », « Loisirs », « Direct », « Egalite », « Round Robin », et pour E-20 à E-33 les trois tableaux « Compétition », « Jeune », « Loisir »). L'assistant d'import comporte quatre étapes : source, colonnes, tableaux, aperçu.

### E.1 Fichiers au format simple (`Nom;Prenom;Niveau;Tableaux`)

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| E-01 | Joueurs → « Importer un CSV » → fichier `01-joueurs-08-seniors.csv`. | Séparateur « point-virgule » détecté, en-tête détecté, colonnes reconnues automatiquement (Nom, Prénom, Niveau, Tableau) et tableau « Seniors M » associé d'office : l'assistant arrive directement sur l'aperçu (`8 joueurs à importer, 8 inscriptions`). Import : 8 joueurs créés et inscrits. | ☐ |
| E-02 | Fichier `05-import-avec-erreurs.csv`. | Colonnes reconnues ; étape Tableaux : le groupe « Inexistant » exige un choix (tableau existant ou « Ne pas inscrire »). Aperçu : « Sansprenom » en erreur (prénom manquant), « Niveau » en erreur (niveau invalide), le second « Valide Jean » signalé comme **doublon de la ligne 2 — ignoré**. Le bouton d'import reste désactivé tant qu'une ligne est en erreur. | ☐ |
| E-03 | Écarter les deux lignes en erreur (case de la ligne) puis importer. | Le compteur passe à « 2 joueurs à importer » ; import accepté ; les joueurs créés sont « Valide Jean » (une seule fois) et « TableauInconnu Paul » (sans tableau si « Ne pas inscrire »). | ☐ |
| E-04 | Réimporter `01-joueurs-08-seniors.csv`. | Refus par le serveur : joueurs déjà présents dans le tournoi, listés par **numéro de ligne du fichier** ; aucun doublon créé. | ☐ |
| E-05 | Importer `06-joueurs-windows-1252.csv`. | Accents corrects (Éluard, Élodie, Lefèvre, Noël…) ; aucun caractère `�`. | ☐ |
| E-06 | Importer `08-joueurs-sans-niveau-ni-entete.csv` (sans en-tête). | Case « La première ligne contient les titres » décochée par défaut ; colonnes proposées par position (Nom, Prénom) ; joueurs créés avec niveau 0 et sans inscription. | ☐ |
| E-07 | Politique « Maximum N = 1 » ; importer `09-joueurs-multi-tableaux.csv` (3 joueurs dans deux tableaux). | Refus par le serveur avec violations de politique **forçables** ; « Forcer l'import » crée les joueurs et inscriptions. | ☐ |
| E-08 | Importer un fichier dont un tableau cible est `Actif`. | Erreurs de ligne (« tableau déjà lancé »). | ☐ |
| E-09 | Importer un fichier vide, puis un fichier non CSV (image renommée). | Message clair (« aucune ligne à importer » / fichier illisible), aucun plantage. | ☐ |
| E-10 | Importer 200 lignes (dupliquer le jeu 02 avec noms différents). | Aperçu et import acceptés en quelques secondes. | ☐ |
| E-11 | Fichier avec noms accentués et apostrophes `D'Artagnan;Étienne`. | Importés correctement. | ☐ |

### E.2 Export d'un formulaire Google Forms (`10-export-google-forms-synthetique.csv`)

Ce fichier reproduit les défauts d'un vrai export (données fictives) : séparateur virgule, colonnes Horodateur / Téléphone / Courriel / Présent et deux colonnes vides, des lignes saisies à la main sans horodateur, une ligne vide, un doublon, valeurs de « Tableau » en plusieurs graphies (`Compétition`, `Competition`, `Compétiton`, `compétiton`, `Compétion `, `loisir`, `loisir `).

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| E-20 | Importer le fichier. | Séparateur « virgule » détecté, en-tête détecté, 63 lignes de données. | ☐ |
| E-21 | Étape Colonnes. | Nom → Nom, Prénom → Prénom, Tableau → Tableau(x) ; **Horodateur, Téléphone, Courriel, Présent et les deux colonnes vides → Ignorer**, avec la mention que les coordonnées ne sont jamais importées. | ☐ |
| E-22 | Changer « Nom » en « Ignorer » puis continuer. | Refus : un nom est obligatoire ; message explicite. Remettre « Nom ». | ☐ |
| E-23 | Étape Tableaux. | **3 groupes** seulement : « Compétition » (17 inscriptions, graphies regroupées listées), « Loisir » (33) et « Jeune » (12) ; chacun présélectionné sur le tableau de même nom. | ☐ |
| E-24 | Sans tableau « Compétition » existant dans le tournoi. | Le groupe n'a pas de suggestion ; avertissement avec lien « Créer un tableau » ; choix possible : un autre tableau ou « Ne pas inscrire ». | ☐ |
| E-25 | Aperçu. | 61 joueurs à importer et 61 inscriptions ; 1 ligne vide ignorée ; **1 doublon ignoré** (« Doublon de la ligne X — ignoré ») ; aucune erreur ; lignes en anomalie filtrables. | ☐ |
| E-26 | Vérifier la ligne dont la colonne Présent vaut `<oui` ou est vide. | Aucun effet : la colonne est ignorée, les deux joueurs sont importés. | ☐ |
| E-27 | Importer. | Joueurs créés au statut **Présent**, inscrits au bon tableau, **sans aucune donnée de contact** (vérifier dans la liste des joueurs et dans la réponse réseau : pas de téléphone ni courriel). | ☐ |
| E-28 | Joueurs → contrôle de présence le jour J : passer quelques joueurs en `Absent`. | Le pointage se fait dans l'application (liste des joueurs) ; ils sont exclus de la génération des poules. | ☐ |
| E-29 | Réimporter un second export du **même formulaire**. | La correspondance des colonnes et des tableaux est restaurée : l'assistant saute à l'aperçu avec le lien « Modifier la correspondance ». | ☐ |
| E-30 | Vider les données du site du navigateur puis réimporter. | L'assistant redemande la correspondance (mémoire perdue) sans erreur. | ☐ |
| E-31 | Écarter une ligne dans l'aperçu puis la réintégrer. | Compteurs recalculés à chaque action. | ☐ |
| E-32 | Doublon dont l'autre ligne inscrivait à un tableau différent (modifier le fichier : même personne en « Jeune » puis en « Loisir »). | Le second est ignoré avec la mention « tableaux différents » ; vérifier l'inscription finale (seulement celle de la première ligne). | ☐ |
| E-33 | Même fichier réimporté après un premier import réussi. | Refus du serveur : tous les joueurs existent déjà, erreurs par ligne du fichier d'origine. | ☐ |

### E.3 Autres structures de formulaire

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| E-40 | Copier-coller depuis Google Sheets : ouvrir le fichier dans un tableur, sélectionner les cellules, copier, coller dans la zone de texte de l'assistant. | Séparateur « tabulation » détecté ; même résultat que l'import du fichier. | ☐ |
| E-41 | Fichier avec une seule colonne « Nom complet » (« Léa Martin »). | Rôle « Nom complet » proposé ; choix « Prénom puis nom » ou « Nom puis prénom » ; découpage au premier espace, vérifiable dans l'aperçu. | ☐ |
| E-42 | Cellule contenant plusieurs tableaux (`Open, Loisirs` ou `Open; Loisirs`). | Deux inscriptions par ligne ; groupes de valeurs distincts. | ☐ |
| E-43 | Colonne « Niveau » avec `1 200`, `1200,5`, `abc`, vide. | 1200 ; 1200 ; erreur de ligne ; 0. | ☐ |
| E-44 | Fichier avec guillemets et virgules dans une cellule (`"Dupont, Jean"`), et un retour à la ligne dans une cellule. | Cellule lue en entier ; ligne unique dans l'aperçu avec le bon numéro de ligne. | ☐ |
| E-45 | Intitulés de colonnes différents (« Nom de famille », « First name », « Catégorie », « Classement »). | Rôles proposés correctement ; sinon sélection manuelle possible. | ☐ |
| E-46 | Fichier sans colonne tableau. | Étape Tableaux ignorée ; joueurs créés sans inscription. | ☐ |
| E-47 | Fermer l'assistant (Échap) à chaque étape. | Aucun import partiel ; rouvrir recommence à l'étape Source. | ☐ |
| E-48 | Navigation clavier et lecteur d'écran dans l'assistant. | Indicateur « Étape n sur 4 » annoncé, focus placé à chaque changement d'étape, tableaux avec en-têtes. | ☐ |

---

## F. Paramétrage des tableaux (US 2.1)

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| F-01 | Tableaux → Créer un tableau : voir les valeurs par défaut. | 3 manches gagnantes, 11 points par manche. | ☐ |
| F-02 | Créer « Toutes Catégories » au format **Poules puis tableau**, consolante, tableau intégral du principal et de la consolante. | Création acceptée ; configuration relue à l'identique. | ☐ |
| F-03 | Cocher « tableau intégral de la consolante » sans consolante. | Refusé / désactivé tant que la consolante n'est pas cochée. | ☐ |
| F-04 | Créer un tableau `Tableau direct` et un tableau `Poule unique`. | Les options de poules sont masquées ou refusées pour ces formats. | ☐ |
| F-05 | Nom en doublon : « Seniors M », puis « seniors m », puis « SÉNIORS M ». | Refus : nom déjà utilisé (insensible à la casse et aux accents). | ☐ |
| F-06 | Manches gagnantes : 1, 2, 3, 4 ; points : 11, 15, 21. | Toutes les combinaisons acceptables ; autres valeurs impossibles. | ☐ |
| F-07 | Qualifiés par poule : 0, 1, `taille de poule − 1`, `taille de poule`. | 0 et `taille` refusés ; 1 et `taille − 1` acceptés. | ☐ |
| F-08 | Nom vide / 81 caractères. | Refusé. | ☐ |
| F-09 | Politique « Groupes exclusifs » : renseigner un groupe de 41 caractères. | Refusé (limite 40). | ☐ |
| F-10 | Modifier la configuration d'un tableau dont les poules sont générées. | Les poules sont supprimées (avertissement visible), à régénérer. | ☐ |
| F-11 | Supprimer un tableau `Brouillon` (confirmation). | Supprimé ainsi que ses inscriptions ; les joueurs restent. | ☐ |
| F-12 | Modifier / supprimer un tableau `Actif`. | Impossible (« ne peut plus être modifié »). | ☐ |
| F-13 | Liste des tableaux. | Nom, format, statut (`Brouillon`/`Actif`), nombre d'inscrits. | ☐ |

---

## G. Poules : génération, ajustement, classement (US 2.2, 2.3)

### G.1 Génération

Précondition : « Seniors M » (poules de 4, 2 qualifiés, consolante) avec les 8 joueurs du jeu 01.

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| G-01 | Ouvrir le tableau → « Générer les poules ». | 2 poules : **A** = Martin, Thomas, Robert, Durand ; **B** = Bernard, Dubois, Richard, Petit (répartition en serpentin par niveau). | ☐ |
| G-02 | Calendrier d'une poule de 4 (numéroter les joueurs p1..p4 dans l'ordre affiché). | 6 matchs dans l'ordre : p1–p4, p2–p3, p1–p3, p2–p4, p1–p2, p3–p4. | ☐ |
| G-03 | Poules de 3 (tableau « Loisirs », 6 joueurs, poules de 3). | 2 poules de 3, 3 matchs par poule dans l'ordre p1–p3, p2–p3, p1–p2. | ☐ |
| G-04 | Générer avec moins de 3 joueurs, puis avec 5 joueurs (poules de 3 ou 4 non réalisables). | Message explicite (« pas assez de joueurs » / « répartition impossible »), aucune poule créée. | ☐ |
| G-05 | Joueurs `Absent` ou `Forfait` avant génération. | Exclus de la répartition (seuls les `Présent`). | ☐ |
| G-06 | Joueurs de même niveau, ou sans niveau. | Répartition valide ; l'ordre entre joueurs de même niveau est aléatoire (régénérer plusieurs fois : varie). | ☐ |
| G-07 | « Régénérer les poules ». | Poules remplacées, matchs recréés au statut `Prêt`. | ☐ |
| G-08 | Poule de 3 joueurs ou 4 selon le nombre : 9 joueurs, poules de 3 ; 10 joueurs, poules de 3 ou 4 selon la config. | Tailles de poule 3 ou 4 uniquement ; les plus grandes poules sont nommées en premier. | ☐ |

### G.2 Ajustement manuel

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| G-10 | Glisser-déposer « Durand » de la poule A vers la poule B. | Joueur déplacé, matchs des deux poules recalculés. | ☐ |
| G-11 | Alternative clavier : action « Déplacer vers… » sur un joueur. | Mêmes effets sans souris. | ☐ |
| G-12 | Déplacer jusqu'à ce qu'une poule n'ait plus que 2 joueurs, puis tenter de retirer un joueur de cette poule. | Refus : la poule d'origine doit garder au moins 2 joueurs. | ☐ |
| G-13 | La poule d'arrivée après déplacement. | Reste ordonnée par niveau (têtes de série). | ☐ |
| G-14 | Tenter de déplacer depuis un second onglet après validation des poules. | Refus : tableau non modifiable. | ☐ |

### G.3 Validation et classement

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| G-20 | « Valider les poules ». | Statut `Actif`, message « Les poules sont validées… », plus aucune modification possible, matchs `Prêt` dans la Salle. | ☐ |
| G-21 | Jouer la poule A : Martin bat tout le monde 3-0, Thomas bat Robert et Durand, Robert bat Durand. | Classement A : 1 Martin (6 pts, 3–0), 2 Thomas (5 pts, 2–1), 3 Robert (4 pts, 1–2), 4 Durand (3 pts, 0–3). Points : victoire 2, défaite 1. | ☐ |
| G-22 | Colonne « Manches +/− » du classement. | Différence signée des manches (+9, +3, −3, −9 pour G-21 avec des 3-0). | ☐ |
| G-23 | Poule de 3 `04-joueurs-03-egalite-parfaite.csv` (tableau « Egalite », poules de 3, 2 qualifiés) : Alpha bat Bravo, Bravo bat Charlie, Charlie bat Alpha, **tous en 11-5, 11-5, 11-5**. | Les 3 joueurs à 4 points et rang 1 ; marqueur « Égalité » sur chacun ; « Égalités à trancher » dans les blocages de phase finale. | ☐ |
| G-24 | Même poule avec scores différents (Alpha–Bravo 11-2×3, Bravo–Charlie 11-5×3, Charlie–Alpha 11-9×3). | Départage par goal-average particulier : ratio de manches égal (9/0 pour tous), puis ratio de points ; le classement se déduit sans marqueur d'égalité. Vérifier que Alpha (le plus de points marqués/encaissés) est premier. | ☐ |
| G-25 | Poule de 4 avec deux joueurs à égalité de points : le joueur A bat B. | A classé devant B (confrontation directe). | ☐ |
| G-26 | Forfait d'un joueur de poule (statut `Forfait`) après validation des poules. | Ses matchs non terminés sont attribués à ses adversaires ; compté **0 point** ; manches et points du forfait **non comptés** dans les quotients des autres joueurs. | ☐ |
| G-27 | Un classement tant que la poule n'est pas terminée. | Étiqueté « En cours » / « Provisoire » ; le marqueur « Égalité » ne s'affiche pas pour un joueur qui n'a encore joué aucun match. | ☐ |
| G-28 | « Poule unique » (jeu 07, 6 joueurs, tableau « Round Robin ») : générer, valider, jouer toute la poule. | 15 matchs ; classement final unique ; pas de phase finale. | ☐ |

---

## H. Salle : file d'appel, affectation, conflits (US 3.1, 3.2)

Précondition : « Seniors M » actif (jeu 01), poules non jouées. Deux fenêtres juge-arbitre (P1, P2).

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| H-01 | Ouvrir la Salle. | Tuiles « Tables occupées 0 / 6 », « Matchs joués 0 / 12 », « À valider 0 » ; grille de 6 tables libres ; « File d'appel — 12 matchs prêts ». | ☐ |
| H-02 | Libellés de la file : poule, tableau, « Prénom n'a pas encore joué » pour chaque joueur. | Présents pour chaque match. | ☐ |
| H-03 | « Affecter » sur le match 1 → choisir la Table 2 → « Affecter ». | Table 2 : « EN COURS », noms des joueurs, « appelé à HH:MM » (heure locale) ; la file passe à 11 ; P2 se met à jour sans recharger. | ☐ |
| H-04 | Glisser un match de la file sur une table libre. | Même effet que H-03. | ☐ |
| H-05 | Les autres matchs de la file des joueurs occupés. | Verrouillés : badge « Prénom Nom occupé (T02) », bouton « Affecter » désactivé. | ☐ |
| H-06 | Annexe B, B-API-2 : forcer l'affectation d'un match verrouillé via l'API. | HTTP 409 `PLAYER_BUSY` avec la liste `busyPlayers` ; la table visée reste libre. | ☐ |
| H-07 | Annexe B, B-API-3 : affecter deux matchs différents à la même table. | Le second refusé : 409 `TABLE_NOT_FREE` ; message clair si fait depuis l'interface. | ☐ |
| H-08 | Course : sur P1 et P2, ouvrir le dialogue « Affecter » du même match puis valider sur les deux. | Un seul réussit ; l'autre affiche une erreur explicite (match déjà affecté) ; aucune double occupation. | ☐ |
| H-09 | « Appeler le prochain match ». | Affecte le premier match éligible à la première table libre ; désactivé avec raison visible s'il n'y a ni table libre ni match éligible. | ☐ |
| H-10 | Tri « Ordre des tableaux » / « Repos le plus long ». | Le second classe d'abord les matchs dont les joueurs attendent le plus (ceux qui n'ont jamais joué passent en tête). | ☐ |
| H-11 | Filtre « Tous les tableaux » / un tableau précis (avec 2 tableaux actifs). | La file ne montre que le tableau choisi. | ☐ |
| H-12 | Après un match terminé : temps de repos. | La file affiche l'heure de fin du dernier match de chaque joueur concerné. | ☐ |
| H-13 | Carte d'une table `En cours` → « Annuler l'appel ». | Match de nouveau `Prêt`, table libre, file +1, mobile revenu à « En attente ». | ☐ |
| H-14 | Carte d'une table `En cours` → « Déplacer vers… » une autre table. | Match sur la nouvelle table, l'ancienne libre ; la liste n'offre pas les tables occupées ; message « Aucune autre table libre » si aucune. | ☐ |
| H-15 | « Déclarer le forfait » sur un match en cours → choisir le joueur. | Confirmation demandée ; l'adversaire gagne ; table libre ; match listé dans les résultats avec mention de forfait. | ☐ |
| H-16 | Joueur au statut `Forfait` (Joueurs) alors que ses matchs sont `Prêt`, `En cours` et `À valider`. | Tous attribués aux adversaires ; tables libérées ; message « N matchs attribués par forfait ». | ☐ |
| H-17 | Avec tous les joueurs occupés / aucune table libre. | « Aucune table libre pour le moment » ; glisser-déposer impossible. | ☐ |
| H-18 | File vide (tous les matchs joués). | « Aucun match prêt à appeler. » | ☐ |
| H-19 | Indicateur de connexion de la Salle (pastille « Connecté »). | Passe à « Reconnexion » si l'API est coupée, revient et resynchronise sans recharger (couper puis relancer `start-api.cmd`). | ☐ |
| H-20 | Heure d'affectation en changeant de fuseau/horloge du PC (optionnel). | L'heure affichée suit l'horloge locale ; pas de décalage d'heure d'été. | ☐ |

---

## I. Feuilles de match (US 3.2)

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| I-01 | Affecter 2 matchs (tables 1 et 2), puis « Imprimer les feuilles ». | Page `/t/<id>/admin/feuilles-de-match` : une feuille A4 par match. | ☐ |
| I-02 | Contenu d'une feuille (mode **HYBRID**). | Nom du tournoi, tableau et poule, « TABLE n » en grand, « Prénom NOM » des deux joueurs, grille des manches (`2 × manches gagnantes − 1` lignes : 5 pour 3 manches), « Score final en manches », vainqueur, signatures arbitre et juge-arbitre, **QR code individuel** et son URL. | ☐ |
| I-03 | Scanner le QR de la feuille. | Ouvre `/t/<id>/match/<matchId>` : saisie du score du match. | ☐ |
| I-04 | Mode **QR_CODE** : même page. | Pas de QR de feuille requis (vérifier et noter le comportement observé ; l'US prévoit les feuilles pour PAPER_SHEET et HYBRID). | ☐ |
| I-05 | Mode **PAPER_SHEET** : feuilles. | Feuilles imprimables sans QR individuel. | ☐ |
| I-06 | Sans match en cours : « Imprimer les feuilles ». | « Aucune feuille à imprimer. Affectez d'abord les matchs à une table. » | ☐ |
| I-07 | URL `…/feuilles-de-match?matchIds=<id1>,<id2>`. | Seules les feuilles des matchs désignés. | ☐ |
| I-08 | Aperçu d'impression (Ctrl+P). | Une feuille par page, thème clair forcé, barre d'outils masquée, pas de coupure au milieu de la grille. | ☐ |
| I-09 | Bouton « Retour à la salle ». | Retour à la Salle. | ☐ |
| I-10 | Match avec 1 manche gagnante / 4 manches gagnantes. | Grille de 1 et 7 lignes respectivement. | ☐ |
| I-11 | Noms longs ou accentués. | Lisibles, sans débordement. | ☐ |

---

## J. Saisie du score sur mobile (US 4.1)

Précondition : un match `Prêt` ; téléphone sur `/t/<id>/table/1` (ou onglet émulation mobile 390 px). Table 1 libre.

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| J-01 | Ouvrir la page sans match. | Thème sombre ; « En attente d'un match », « Table 1 libre » ; aucune authentification demandée. | ☐ |
| J-02 | Depuis la Salle, affecter un match à la table 1 pendant que la page reste ouverte. | La page affiche le match **sans recharger** : « TABLE 1 », tableau et poule, « 3 manches gagnantes · 11 points », deux noms, score « 0 – 0 ». | ☐ |
| J-03 | Saisir `11-8`, `9-11`, `11-10`. | Erreur sur la manche 3 (écart de 2 points requis) ; bouton « Envoyer le score au juge-arbitre » désactivé. | ☐ |
| J-04 | Corriger en `11-8`, `9-11`, `12-10`, `11-6`. | Plus d'erreur, vainqueur affiché (3 manches contre 1), bouton actif. | ☐ |
| J-05 | Envoyer. | Écran « Score transmis, en attente de validation » ; récapitulatif par manche ; toute nouvelle saisie verrouillée ; le juge-arbitre reçoit l'alerte immédiatement. | ☐ |
| J-06 | Recharger la page du téléphone. | Toujours l'écran de confirmation (état serveur). | ☐ |
| J-07 | Saisir `11-0`, `11-0`, `11-0` (3-0). | Accepté (5 manches max, arrêt dès 3 gagnées). | ☐ |
| J-08 | Après 3 manches gagnées par un joueur, tenter d'ajouter une manche. | La saisie s'arrête (pas de ligne supplémentaire ou refus). | ☐ |
| J-09 | Saisir un score incomplet (une seule manche à 11-8 pour un match en 3 manches gagnantes). | Envoi désactivé : vainqueur non déterminé. | ☐ |
| J-10 | Valeurs invalides : négatif, décimal (`11,5`), lettres, vide dans un seul champ. | Refus ou erreur de champ ; pas d'envoi. | ☐ |
| J-11 | Écarts à plus de 11 points : `14-12` ; `13-12` ; `10-12` ; `12-12`. | `14-12` valide ; `13-12` et `12-12` invalides ; `10-12` valide pour le joueur 2. | ☐ |
| J-12 | « Effacer la dernière manche ». | La dernière ligne est vidée / supprimée, le formulaire se réévalue. | ☐ |
| J-13 | Tableau avec 21 points et 2 manches gagnantes (créer « Loisirs 21 »). | Règles appliquées : `21-19` valide, `21-20` invalide, `22-20` valide ; 2 manches suffisent. | ☐ |
| J-14 | Tableau en 1 manche gagnante et en 4 manches gagnantes. | Nombre de manches cohérent (1 ; jusqu'à 7). | ☐ |
| J-15 | Le juge-arbitre **rejette** le score. | Le téléphone revient au formulaire vide **sans recharger**. | ☐ |
| J-16 | Le juge-arbitre **valide**. | Le téléphone revient à « En attente d'un match » sans recharger. | ☐ |
| J-17 | Deux téléphones sur la même table : l'un envoie. | L'autre passe à l'écran de confirmation ; un second envoi par l'API est refusé (409) — annexe B, B-API-4. | ☐ |
| J-18 | Mode **PAPER_SHEET** : ouvrir la table avec un match en cours. | Le match est affiché **sans formulaire** (message de score papier) ; l'API refuse la soumission (403 `SCORE_ENTRY_DISABLED`). | ☐ |
| J-19 | Couper le Wi-Fi du téléphone pendant la saisie, le rétablir. | Bannière de connexion perdue, pastille « Reconnexion » ; au retour la page se resynchronise ; vérifier que les valeurs saisies ne sont pas perdues (noter le comportement). | ☐ |
| J-20 | Page match `/t/<id>/match/<matchId>` : match `Prêt`, `En cours`, `À valider`, `Terminé`, forfait. | `Prêt` : information « pas encore appelé » ; `En cours` : formulaire ; `À valider` : confirmation ; `Terminé` : récapitulatif des manches ; forfait : « Victoire par forfait de … ». | ☐ |
| J-21 | Envoi sans connexion puis réessai. | Message d'échec compréhensible, bouton réutilisable. | ☐ |
| J-22 | Retour haptique (Android) à l'envoi. | Brève vibration. | ☐ |
| J-23 | Bascule clair / sombre (bouton soleil/lune). | Thème changé, lisible, contraste suffisant des deux côtés. | ☐ |
| J-24 | Soumissions répétées (annexe B, B-API-5, 61 appels en une minute). | Au-delà de 60 : HTTP 429. | ☐ |
| J-25 | Chargement initial de la page table sur 4G simulée (outils de développement). | Interactive en moins de 3 secondes (bundle léger). | ☐ |
| J-26 | Accessibilité : parcours au clavier / lecteur d'écran sur le formulaire. | Champs étiquetés (« Manche 1, points de … »), erreurs annoncées, ordre de tabulation logique. | ☐ |

---

## K. Validation, rejet, correction par le juge-arbitre (US 4.2)

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| K-01 | Un score est envoyé depuis un téléphone. | Apparition immédiate dans « À valider » avec animation, tuile « À valider » passée en alerte, ligne `T01 · Poule A · Seniors M · heure · joueurs · score · Vainqueur · détail des manches`. | ☐ |
| K-02 | Activer le son (« Son coupé » → actif), envoyer un score. | Bip à l'arrivée ; désactiver coupe le son. | ☐ |
| K-03 | « Valider ». | Match `Terminé`, **table libre**, ligne dans « Derniers résultats », compteur « Matchs joués » +1, classement de poule mis à jour. | ☐ |
| K-04 | « Corriger » sur un score à valider : inverser les joueurs (saisir le score inverse) puis « Corriger et valider ». | Vainqueur recalculé, match terminé, table libre. | ☐ |
| K-05 | « Corriger » avec un score invalide (`11-10`). | Refusé, message sur la manche concernée ; le match reste `À valider`. | ☐ |
| K-06 | « Rejeter » (confirmation). | Score supprimé, match `En cours`, table toujours occupée, formulaire vide sur le téléphone. | ☐ |
| K-07 | Match sur papier : cliquer la table `En cours` → « Saisir le score » → valider. | Match directement `Terminé` sans passer par le mobile. | ☐ |
| K-08 | Plusieurs scores à valider. | Ordonnés du plus ancien au plus récent. | ☐ |
| K-09 | Plus de 10 matchs terminés. | « Derniers résultats » : 10 maximum, du plus récent au plus ancien. | ☐ |
| K-10 | Correction d'un match de poule terminé (« Derniers résultats » → Corriger), avant génération de la phase finale. | Score et vainqueur modifiés, **finished_at inchangée** (heure de fin d'origine), classement de poule recalculé. | ☐ |
| K-11 | Corriger un match gagné par forfait. | Impossible : « Match gagné par forfait. Un forfait ne se corrige pas. » | ☐ |
| K-12 | Deux juges-arbitres valident le même match presque en même temps. | Un seul réussit ; l'autre reçoit une erreur d'état, pas de double libération de table. | ☐ |
| K-13 | Valider un match alors que la table a été libérée / le match annulé entre-temps. | Erreur explicite, état de la Salle rafraîchi. | ☐ |
| K-14 | Annexe B : valider sans jeton. | HTTP 401. | ☐ |
| K-15 | Match `En cours` : « Valider » sans saisir de score. | Refusé (score à saisir). | ☐ |
| K-16 | Journal : après quelques actions, la table `domain_events` contient une ligne par changement d'état (accès base optionnel). | Une entrée par transition avec horodatage. | ☐ |

---

## L. Écran live (US 5.1)

Précondition : P4 sur `/t/<id>/live`, aucune authentification.

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| L-01 | Ouvrir le live sans match. | En-tête nom + date, pastille « Connecté », « Mis à jour à HH:MM », bouton « Carrousel automatique », onglets Tables / Poules / Tableaux ; 6 tables « Libre ». | ☐ |
| L-02 | Scénario Gherkin : affecter le match « Bob vs David » à la Table 6 (adapter les noms). | La table 6 s'affiche **immédiatement** avec les deux noms et « Nouveau », sans rafraîchissement. | ☐ |
| L-03 | Attendre 2 minutes sans recharger. | Le badge « Nouveau » et la mise en évidence s'éteignent seuls. | ☐ |
| L-04 | Un score est envoyé pour ce match. | La table affiche « Score en validation » (le score n'est pas affiché). | ☐ |
| L-05 | Le juge-arbitre valide. | La table redevient « Libre » ; l'onglet Poules reflète le résultat. | ☐ |
| L-06 | Onglet **Poules**. | Une carte par poule : classement (rang, joueur, Pts, V–D, Manches +/−), « Provisoire » tant que non terminée puis « Terminée », résultats des matchs (score ou tiret, « En cours » signalé), « Égalité » seulement pour des joueurs ayant joué. | ☐ |
| L-07 | Onglet **Tableaux** avant phase finale. | Carte par tableau : nom, format, « En cours »/« Inscriptions », barre « Matchs joués x / n ». | ☐ |
| L-08 | Onglet **Tableaux** après génération du tableau final. | Les arbres sont dessinés sous la carte (barrage, quarts, demis, finale, matchs de classement) ; cartes de match avec noms, scores, états ; libellés « Vainqueur Demi-finale 1 » pour les joueurs inconnus. | ☐ |
| L-09 | Carrousel actif (fenêtre ≥ 1024 px), `?intervalle=5`. | Bascule toutes les 5 secondes Tables → Poules → Tableaux ; indicateur d'étape (page des poules, « Tableau n sur m »). | ☐ |
| L-10 | `?intervalle=2`, `?intervalle=500`, `?intervalle=abc`. | Valeurs hors 5–120 ou invalides → durée par défaut 15 s (ou bornée) ; pas d'erreur. | ☐ |
| L-11 | Cliquer manuellement un onglet pendant le carrousel. | Le carrousel se suspend ; le bouton permet de le réactiver. | ☐ |
| L-12 | Aucune poule active / aucun tableau. | Le carrousel saute les vues vides ; sélectionnée à la main : « Aucune poule en cours. » / « Aucun tableau pour le moment. » | ☐ |
| L-13 | Plus de 4 poules (jeu 02, 5 poules). | Le carrousel pagine les poules (≤ 4 par page) ; en pause, toutes les poules défilent. | ☐ |
| L-14 | Scénario Gherkin 2 : couper la connexion de P4 (onglet « Hors ligne » ou arrêt de l'API) pendant que 2 matchs se terminent, puis la rétablir. | Bannière « Connexion perdue » puis disparition ; l'écran affiche l'état à jour des tables et classements **sans recharger**. | ☐ |
| L-15 | Arrêter l'API 1 minute, la relancer. | Reconnexion automatique (backoff), resynchronisation complète. | ☐ |
| L-16 | Grand écran 1920×1080, clair puis sombre, mode plein écran (F11). | Noms ≥ 2 rem lisibles à distance dans la vue Tables ; aucun défilement vertical en mode carrousel pour ≤ 12 tables et ≤ 4 poules par page. | ☐ |
| L-17 | Mobile 390 px. | Barre d'onglets fixe en bas ; carrousel inactif au chargement ; pas de débordement horizontal. | ☐ |
| L-18 | Tournoi à 24 tables. | La grille reste lisible (adaptation de la taille) ; noter le débordement éventuel. | ☐ |
| L-19 | Annonce accessible : lecteur d'écran sur un nouvel appel. | « Table 6 : Bob contre David » annoncé sans voler le focus. | ☐ |
| L-20 | `prefers-reduced-motion` activé dans l'OS. | Aucune animation de transition ni de pulsation. | ☐ |
| L-21 | Laisser l'écran 30 minutes avec des événements réguliers. | Pas de ralentissement ni de fuite mémoire visible ; la pastille reste « Connecté ». | ☐ |
| L-22 | Tournoi inexistant sur `/live`. | « Tournoi introuvable ». | ☐ |

---

## M. Phase finale : barrages, exemptions, tableau intégral, cascade (US 2.4, 4.2)

> Conventions des scénarios scriptés : dans chaque poule, le joueur le **mieux classé (niveau le plus haut)** gagne tous ses matchs en 3-0 `11-5, 11-5, 11-5`. Les classements de poule suivent donc l'ordre des niveaux.
> Avec des poules de 3 ou 4 joueurs et 2 qualifiés par poule, le nombre de qualifiés est toujours `2 × nombre de poules` : le cas « 11 qualifiés » de l'US 2.4 s'éprouve avec le **tableau direct à 11 joueurs** (M-30).

### M.1 Blocages et génération (8 joueurs, jeu 01)

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| M-01 | Tableau actif, aucun match joué : panneau « Phase finale ». | Classements de poule provisoires ; raison visible « Poules non terminées » ; « Générer le tableau final » désactivé. | ☐ |
| M-02 | Appel direct à l'API (B-API-6) pour générer. | HTTP 409 `FINAL_PHASE_NOT_READY` avec `blockers: ["POOLS_NOT_FINISHED"]`. | ☐ |
| M-03 | Terminer toutes les poules (scénario scripté). | Bouton actif. | ☐ |
| M-04 | « Générer le tableau final ». | **Principal** (4 engagés, « Tableau intégral ») : Demi-finale 1, Demi-finale 2, « Places 3 à 4 · Match pour la 3e place », Finale. **Consolante** (4 engagés, intégral si coché) de même structure. | ☐ |
| M-05 | Appariements du principal. | Demi-finale 1 : tête de série 1 contre la 4 ; Demi-finale 2 : 2 contre 3 ; les têtes de série sont : 1ers de poule d'abord (A puis B), puis 2es (A puis B). Vérifier qu'aucune demi-finale n'oppose deux joueurs de la même poule. | ☐ |
| M-06 | Statuts après génération. | Demies : `À jouer` (Prêt) ; finale et petite finale : `En attente`, avec « Vainqueur Demi-finale 1 »/« Perdant Demi-finale 1 » à la place des noms. | ☐ |
| M-07 | La Salle. | Les demi-finales sont dans la file d'appel, étiquetées « Demi-finale 1 » / « Consolante · Demi-finale 1 ». | ☐ |
| M-08 | Rejouer « Générer » (second appel). | HTTP 409 `FINAL_PHASE_ALREADY_GENERATED`. | ☐ |
| M-09 | Détail du tableau : la liste des poules. | Les matchs de poule restent listés ; les matchs de l'arbre n'y figurent pas (ils sont dans l'arbre et la Salle). | ☐ |
| M-10 | Écran live. | Mise à jour immédiate de l'onglet Tableaux avec les deux arbres. | ☐ |

### M.2 Progression dans l'arbre

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| M-11 | Jouer la Demi-finale 1 (joueur 1 gagne). | Le vainqueur apparaît dans la Finale (position 1), le perdant dans le match pour la 3e place ; ils passent d'`En attente` à `À jouer` quand les deux adversaires sont connus. | ☐ |
| M-12 | Jouer la Demi-finale 2. | La Finale et le match pour la 3e place deviennent jouables. | ☐ |
| M-13 | Jouer ces deux matchs. | Principal terminé : classement 1, 2, 3, 4 (places uniques). | ☐ |
| M-14 | Un match d'arbre dans la file d'appel : affecter, saisir le score depuis le mobile, valider. | Fonctionne comme un match de poule ; l'écran table affiche le tour (« Demi-finale 1 »). | ☐ |
| M-15 | Joueur déjà occupé dans un autre tableau : match d'arbre verrouillé. | Badge « occupé (Table n) » comme en poule. | ☐ |

### M.3 Barrages et exemptions (20 joueurs, jeu 02)

Précondition : nouveau tournoi ; tableau « Open » : poules puis tableau, poules de 4, 2 qualifiés, **consolation avec tableau intégral du principal** (consolante sans tableau intégral) ; import du jeu 02 (20 joueurs, 5 poules A à E). Jouer les 30 matchs de poule en scénario scripté, tous en `11-5×3`.

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| M-20 | Poules après génération. | 5 poules de 4 (serpentin : A = têtes 1, 10, 11, 20 ; B = 2, 9, 12, 19 ; C = 3, 8, 13, 18 ; D = 4, 7, 14, 17 ; E = 5, 6, 15, 16). | ☐ |
| M-21 | Générer le tableau final. | Principal à **10 engagés** : P = 8, **2 barrages**, **6 exemptés** ; consolante à 10 engagés. | ☐ |
| M-22 | Exemptés du principal (jeu 02). | Les 5 premiers de poule (Martin, Bernard, Dubois, Thomas, Robert) + le meilleur deuxième (Moreau, 2e de la poule A à performance égale). | ☐ |
| M-23 | Barrages du principal (jeu 02). | « Barrage 1 » : Leroy (2e de B) contre Richard (2e de E) ; « Barrage 2 » : Durand (2e de C) contre Petit (2e de D) ; jamais deux joueurs d'une même poule. Quarts : Martin contre le vainqueur du Barrage 2 ; Thomas contre Robert ; Bernard contre le vainqueur du Barrage 1 ; Dubois contre Moreau. | ☐ |
| M-24 | Nombre et libellés des matchs du principal (tableau intégral). | **15 matchs** : « Barrage 1 », « Barrage 2 », « Quart de finale 1 » à « 4 », « Demi-finale 1 » et « 2 », « Finale », « Places 3 à 4 · Match pour la 3e place », « Places 5 à 8 · Demi-finale 1 » et « 2 », « Places 5 à 8 · Match pour la 5e place », « Places 7 à 8 · Match pour la 7e place », « Places 9 à 10 · Match pour la 9e place ». | ☐ |
| M-25 | Nombre de matchs de la consolante (sans tableau intégral). | **9 matchs** (2 barrages + 4 quarts + 2 demis + finale). | ☐ |
| M-26 | Total de matchs du tournoi (live : barre d'avancement). | 30 (poules) + 15 + 9 = **54**. | ☐ |
| M-27 | Jouer les 2 barrages. | Les vainqueurs prennent leur place en quarts face aux exemptés les mieux classés ; les quarts concernés passent à `À jouer`. | ☐ |
| M-28 | Jouer tous les quarts. | Les perdants (4) vont dans le sous-arbre « Places 5 à 8 » (demi-finales de classement) ; les vainqueurs en demies. | ☐ |
| M-29 | Jouer jusqu'au bout (le joueur 1 gagne chaque match). | Classement du principal : places 1 à 10 **toutes distinctes** (tableau intégral), dont les perdants de barrage classés 9e et 10e ; consolante : 1, 2, 3e–4e (ex æquo), 5e–8e (4 joueurs), 9e–10e. Barre d'avancement du live : **54 / 54**. | ☐ |

### M.4 Tableau direct et 11 joueurs (jeu 03)

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| M-30 | Nouveau tournoi ; tableau « Direct » (format **Tableau direct**) ; importer le jeu 03 (11 joueurs) ; détail du tableau → « Lancer le tableau » (confirmer). | Tableau `Actif` ; l'arbre est généré **immédiatement** (pas de poules) : P = 8, **3 barrages**, **5 exemptés**. | ☐ |
| M-31 | Appariements. | Barrage 1 : Richard (6e) – Simon (11e) ; Barrage 2 : Petit (7e) – Moreau (10e) ; Barrage 3 : Durand (8e) – Leroy (9e). Exemptés : Martin, Bernard, Dubois, Thomas, Robert. | ☐ |
| M-32 | Quarts de finale. | QF1 : Martin contre le vainqueur du Barrage 3 ; QF2 : Thomas contre Robert ; QF3 : Bernard contre le vainqueur du Barrage 2 ; QF4 : Dubois contre le vainqueur du Barrage 1. | ☐ |
| M-33 | Nombre de matchs. | **10 matchs** (3 barrages + 4 quarts + 2 demis + finale ; pas de tableau intégral en format direct). | ☐ |
| M-34 | Classement final (sans tableau intégral). | 1er, 2e, 3e–4e (ex æquo), 5e–8e, 9e–11e (perdants de barrage, plage partagée). | ☐ |
| M-35 | Lancer un tableau direct avec 1 seul joueur présent. | Refusé (pas assez de joueurs). | ☐ |
| M-36 | Tableau direct avec des joueurs `Absent`. | Seuls les `Présent` entrent dans l'arbre. | ☐ |
| M-37 | Tableaux de 2, 3, 4, 5, 6, 7, 9, 16, 17 joueurs (créer des tableaux directs). | Pour chaque N : P = plus grande puissance de 2 ≤ N, B = N − P barrages, E = P − B exemptés. | ☐ |

### M.5 Égalités à trancher

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| M-40 | Tableau « Egalite » (jeu 04, poules de 3, 2 qualifiés) : jouer le cycle Alpha > Bravo > Charlie > Alpha, tous en `11-5×3`. | Panneau : « Égalités à trancher », génération bloquée. | ☐ |
| M-41 | « Trancher une égalité » : ordre Charlie, Alpha, Bravo avec les boutons Monter / Descendre ; Enregistrer l'ordre. | Le classement suit cet ordre ; le blocage disparaît ; « Générer » actif. Le focus clavier reste sur le bouton déplacé. | ☐ |
| M-42 | API : ordre avec un joueur étranger ou un doublon (B-API-7). | HTTP 400 `POOL_TIE_ORDER_INVALID`. | ☐ |
| M-43 | API : ordre pour une poule inconnue. | HTTP 404 `POOL_NOT_FOUND`. | ☐ |
| M-44 | Générer, puis tenter de modifier l'ordre. | Refusé (409 `FINAL_PHASE_ALREADY_GENERATED`) ; annuler d'abord le tableau final. | ☐ |
| M-45 | Générer : qui est qualifié ? | Les 2 premiers selon l'ordre choisi. | ☐ |

### M.6 Annulation et gel des poules

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| M-50 | Phase finale générée, aucun match d'arbre joué : « Annuler le tableau final » (confirmer). | Arbres supprimés ; « Générer » à nouveau possible. | ☐ |
| M-51 | Après annulation, corriger un match de poule puis régénérer. | Classement et qualifiés recalculés ; arbres reconstruits. | ☐ |
| M-52 | Un match d'arbre est `En cours` (ou joué) : « Annuler le tableau final ». | Refus (409 `FINAL_PHASE_RESET_REFUSED`) avec message dans la confirmation. | ☐ |
| M-53 | Phase finale générée : corriger un match de poule. | Refus : « Annulez d'abord le tableau final » (409 `FINAL_PHASE_ALREADY_GENERATED`). | ☐ |
| M-54 | Annuler quand aucune phase finale n'existe ; annuler sur un tableau direct ou une poule unique. | 409 `FINAL_PHASE_NOT_GENERATED` / `FINAL_PHASE_NOT_APPLICABLE`. | ☐ |
| M-55 | Générer sur un tableau `Brouillon`, direct ou poule unique. | Refus (blocage « poules non terminées » ou « non applicable »). | ☐ |

### M.7 Forfaits dans l'arbre

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| M-60 | Avant génération (poules terminées), passer un qualifié `Forfait`, puis générer. | Le joueur perd automatiquement son premier match (adversaire qualifié d'office, match `Terminé` avec mention de forfait) ; si l'adversaire suivant est connu, la chaîne continue. | ☐ |
| M-61 | Pendant l'arbre : passer `Forfait` un joueur en attente de son prochain match (adversaire pas encore connu). | Dès que l'adversaire est connu, le match est attribué automatiquement, sans intervention. | ☐ |
| M-62 | Forfait d'un joueur dont le match est `En cours` / `À valider`. | Match attribué à l'adversaire, table libérée, mobile revenu en attente. | ☐ |
| M-63 | Compteur du message. | « N matchs attribués par forfait » inclut les forfaits en chaîne. | ☐ |
| M-64 | Deux joueurs `Forfait` dans le même match. | Le match est attribué de proche en proche sans blocage (le joueur 2 perd à son tour au tour suivant). | ☐ |
| M-65 | « Déclarer le forfait » sur un match d'arbre prêt. | L'adversaire avance ; propagation immédiate. | ☐ |

### M.8 Correction en cascade (US 4.2)

Précondition : arbre à 4 (jeu 01) : Demi-finale 1 et 2 jouées, Finale jouée.

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| M-70 | Corriger la Demi-finale 1 avec un score différent **sans changer le vainqueur**. | Appliquée directement, **sans confirmation** ; la finale reste `Terminé`. | ☐ |
| M-71 | Corriger la Demi-finale 1 en **changeant le vainqueur**. | Fenêtre : « Cette correction effacera les résultats suivants » avec la liste (Finale, Match pour la 3e place) ; bouton « Corriger et effacer ces résultats ». | ☐ |
| M-72 | Annuler la fenêtre. | Rien n'est modifié. | ☐ |
| M-73 | Confirmer. | Demi-finale 1 corrigée ; Finale et petite finale redeviennent `À jouer` avec les **nouveaux** adversaires ; leurs scores sont effacés ; aucune table n'est impactée. | ☐ |
| M-74 | Rejouer ces matchs. | Le classement se reconstruit ; l'ancien vainqueur n'apparaît plus 1er. | ☐ |
| M-75 | Avec la finale `En cours` (affectée à une table), corriger la Demi-finale 1 en changeant le vainqueur. | Correction **refusée** : liste des matchs bloquants (la Finale) ; aucun bouton de confirmation ; aucune modification. | ☐ |
| M-76 | Finale `À valider` : même correction. | Refus identique. | ☐ |
| M-77 | Correction d'un barrage dans un arbre à 10 : changer le vainqueur d'un barrage joué dont le quart suivant n'est pas joué. | Le quart reçoit le nouveau joueur (pas de confirmation requise car aucun résultat à effacer). | ☐ |
| M-78 | Correction en chaîne sur 3 niveaux (quart → demi → finale tous joués). | Confirmation liste demi et finale ; après confirmation les deux sont effacés. | ☐ |
| M-79 | Correction d'un match perdu par forfait. | Impossible (forfait non corrigeable). | ☐ |
| M-80 | Annexe B, B-API-8 : corriger avec `confirmInvalidation` absent puis `true`. | 409 `CORRECTION_NEEDS_CONFIRMATION` puis 200. | ☐ |
| M-81 | Live et classements pendant la correction. | Mise à jour immédiate des arbres et du classement. | ☐ |

### M.9 Cas limites de l'arbre

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| M-90 | Consolante avec 1 seul joueur non qualifié. | Pas d'arbre de consolante ; ce joueur apparaît dans « Non qualifiés ». | ☐ |
| M-91 | Tableau sans consolante. | Les non-qualifiés sont listés dans « Non qualifiés » (places partagées après le principal). | ☐ |
| M-92 | Une seule poule avec 1 qualifié. | Blocage « Pas assez de joueurs » (moins de 2 qualifiés). | ☐ |
| M-93 | Deux poules, qualifiés = 2 : arbre à 4 ; 3 poules : arbre à 6 (P = 4, 2 barrages, 2 exemptés). | Structures conformes. | ☐ |
| M-94 | Arbre de 16 engagés (8 poules de 4 → 16 qualifiés). | Huitièmes, quarts, demis, finale ; classement intégral sans doublon. | ☐ |

---

## N. Classements et exports CSV / PDF (US 5.2)

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| N-01 | Détail d'un tableau actif → section « Classement final » en cours de tournoi. | Badge « Provisoire » ; sections (Tableau principal, Consolante, Non qualifiés) ; seules les places déjà décidées apparaissent. | ☐ |
| N-02 | Tous les matchs de l'arbre terminés. | Badge « Provisoire » disparu ; liste ordonnée de la place 1 à N. | ☐ |
| N-03 | Tableau intégral (principal à 10, M-29). | Places 1 à 10 **sans ex æquo**. | ☐ |
| N-04 | Élimination simple (consolante à 10 ou tableau direct à 11). | Places partagées : « 3e–4e », « 5e–8e », « 9e–10e »/« 9e–11e » ; le champion 1er, finaliste 2e. | ☐ |
| N-05 | Tableau sans consolante. | Section « Non qualifiés » : même plage de places après le principal. | ☐ |
| N-06 | Poule unique (jeu 07) : classement avec une égalité parfaite. | Les joueurs à égalité partagent l'intervalle de places (ex. 1–3). | ☐ |
| N-07 | Page « Classements » (menu). | Un bloc par tableau lancé ; « Tout exporter en CSV », « Tout exporter en PDF ». | ☐ |
| N-08 | « CSV » d'un tableau. | Fichier `classement-<tableau>.csv` : UTF-8 avec BOM, séparateur `;`, colonnes `Tableau;Section;Place;Joueur` ; ouvert dans Excel, les accents sont corrects et les colonnes séparées. | ☐ |
| N-09 | Joueur nommé `=SOMME(1;1)` ou `+cmd` (créer un joueur). | Dans le CSV, la cellule est préfixée par une apostrophe (pas d'évaluation de formule dans le tableur). | ☐ |
| N-10 | « PDF » d'un tableau. | Fichier `classement-<tableau>.pdf` ouvrable dans Edge/Chrome/Acrobat ; titre, nom du tournoi, date, tableau lisible (place, joueur), accents corrects. | ☐ |
| N-11 | PDF de 20 joueurs ou plus. | Pagination automatique, aucune ligne coupée, en-têtes répétés si prévus. | ☐ |
| N-12 | « Tout exporter » avec plusieurs tableaux. | Fichier unique `classement-tournoi.csv/.pdf` contenant tous les tableaux. | ☐ |
| N-13 | Un seul tableau : « Tout exporter ». | Nom de fichier = nom du tableau. | ☐ |
| N-14 | Export hors connexion Internet : charger la page Classements, couper le réseau (onglet « Hors ligne »), cliquer « Exporter en PDF ». | PDF téléchargé. Remarque : le code d'export est chargé au clic (chunk différé) ; si le test échoue hors ligne, noter si le chunk avait été mis en cache ; refaire en chargeant d'abord un export en ligne. | ☐ |
| N-15 | Corriger un résultat après la fin du tableau (cascade M-73), regarder le classement et refaire l'export. | Classement et exports reflètent immédiatement la correction. | ☐ |
| N-16 | Nom de tableau avec caractères interdits dans un nom de fichier (`Open/Dames:2`). | Nom de fichier assaini, téléchargement correct. | ☐ |
| N-17 | Tableau sans match joué / `Brouillon`. | Pas de classement (« Aucun classement pour le moment »), exports inactifs ou vides sans erreur. | ☐ |
| N-18 | Mise à jour en direct de la page Classements pendant un match validé sur un autre poste. | Rafraîchissement sans recharger. | ☐ |

---

## O. Transverse

### O.1 Temps réel et multi-postes

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| O-01 | 2 juges-arbitres, 2 téléphones, 1 live, 1 spectateur sur le live en mobile : exécuter 5 affectations/validations. | Tous les postes convergent vers le même état en moins de 2 s, sans recharger. | ☐ |
| O-02 | Un client reste ouvert 10 minutes sans activité. | Pas de déconnexion intempestive (battement de cœur) ; pastille « Connecté ». | ☐ |
| O-03 | Couper puis rétablir le Wi-Fi d'un téléphone et d'un PC. | Chaque client se reconnecte seul et se resynchronise. | ☐ |
| O-04 | Relancer `start-api.cmd` pendant que des clients sont connectés. | Les clients se reconnectent ; **les données sont conservées** (tournoi, joueurs, matchs, poules, arbres). | ☐ |
| O-05 | Relancer la base **et** l'API. | Données conservées (dossier `data\`) ; les jetons restent valides (secret JWT conservé en base). | ☐ |
| O-06 | Suppression de `data\` puis relance. | Pile vierge ; anciens liens : « Tournoi introuvable ». | ☐ |

### O.2 Sécurité de l'API (voir annexe B)

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| O-10 | Appeler une route `/admin/…` sans jeton, avec un jeton falsifié, avec un jeton d'un autre tournoi. | 401 dans les trois cas. | ☐ |
| O-11 | Routes publiques sans jeton : `/live`, `/tables/n/active-match`, `/matches/<id>`, `/events/public`. | 200 (lecture seule). | ☐ |
| O-12 | `GET /events/admin` sans jeton. | 401. | ☐ |
| O-13 | Identifiants mal formés (`/api/t/abc/live`, `/matches/xyz`). | 400 `INVALID_REQUEST`, sans trace de pile. | ☐ |
| O-14 | `POST …/submit-score` avec `Content-Type: application/json` et corps vide, puis JSON invalide. | 400 `INVALID_REQUEST` (jamais 500). | ☐ |
| O-15 | Limites de débit : création (20/min), connexion (10/min), saisie de score (60/min). | 429 au-delà ; retour à la normale après la fenêtre. | ☐ |
| O-16 | Corps de requête avec champs en trop ou types erronés (`sets: "abc"`). | 400. | ☐ |
| O-17 | Aucun message d'erreur ne contient de pile technique ou de requête SQL. | Vérifié sur les cas ci-dessus. | ☐ |

### O.3 Accessibilité

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| O-20 | Parcours clavier seul : création de tournoi → import → génération → affectation. | Toutes les actions atteignables, focus visible, ordre logique. | ☐ |
| O-21 | Dialogues (affectation, correction, égalité, confirmation). | Focus piégé dans le dialogue, `Échap` ferme, focus rendu à l'élément déclencheur. | ☐ |
| O-22 | Lecteur d'écran (NVDA) sur la Salle et la table mobile. | Régions et boutons étiquetés ; annonces des changements d'état. | ☐ |
| O-23 | Contraste en thème clair et sombre sur les statuts (`Libre`, `En cours`, `À valider`, `Terminé`) et badges. | Information jamais portée par la seule couleur (icône ou texte), contraste lisible. | ☐ |
| O-24 | Zoom navigateur 200 %. | Pas de perte de fonction ni de chevauchement bloquant. | ☐ |

### O.4 Responsive et navigateurs

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| O-30 | Largeurs 390, 768, 1024, 1440, 1920 px sur Salle, Joueurs, Tableaux, détail de tableau, Classements. | Mises en page utilisables ; tableaux larges défilent horizontalement plutôt que déborder. | ☐ |
| O-31 | Chrome, Edge, Firefox sur PC. | Mêmes comportements ; impression des QR et feuilles correcte. | ☐ |
| O-32 | Safari iOS et Chrome Android : page table, match, live. | Saisie numérique pratique (clavier numérique), pas de zoom intempestif. | ☐ |
| O-33 | Thème clair / sombre : mémorisation et valeurs par défaut par route (admin clair, table sombre, live clair). | Bascule persistante pendant la session ; défaut conforme. | ☐ |

### O.5 Volume et performance

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| O-40 | 64 tables, 200 joueurs importés, 8 tableaux. | Salle chargée en moins de 3 s ; génération de poules en moins de 3 s ; pas de gel de l'interface. | ☐ |
| O-41 | Live avec 40 tables et 10 poules actives. | Défilement/carrousel fluide. | ☐ |
| O-42 | Rafale de 30 validations en 1 minute (scripts annexe B). | Aucune perte d'événement, état final cohérent (compteurs de matchs corrects). | ☐ |

### O.6 Cohérence des données

| ID | Étapes | Résultat attendu | Statut |
| :-- | :-- | :-- | :-- |
| O-50 | Après un tournoi complet : compter les matchs terminés (Salle) = nombre de lignes de classement / matchs attendus. | Cohérent (54 matchs pour M-3, 10 pour M-4). | ☐ |
| O-51 | Une table n'est jamais occupée par deux matchs ni un match sans table `En cours`. | Vérifier en parcourant la Salle et l'API `GET /admin/room` après les tests H, K, M. | ☐ |
| O-52 | Un joueur n'apparaît jamais dans deux matchs `En cours`/`À valider` en même temps. | Idem. | ☐ |
| O-53 | Dates et heures. | Date du tournoi sans décalage de jour ; heures d'appel dans le fuseau local. | ☐ |

---

## Annexe A — Jeux de données (`recette/jeux-de-donnees/`)

| Fichier | Contenu | Usage |
| :-- | :-- | :-- |
| `01-joueurs-08-seniors.csv` | 8 joueurs, niveaux 1500 à 1325, tableau « Seniors M » | S, E-01, G, H, I, J, K, M.1, M.8 |
| `02-joueurs-20-open.csv` | 20 joueurs, niveaux 1800 à 1040, tableau « Open » | M.3 (barrages, 5 poules), L-13 |
| `03-joueurs-11-tableau-direct.csv` | 11 joueurs, niveaux 1600 à 1100, tableau « Direct » | M.4 |
| `04-joueurs-03-egalite-parfaite.csv` | 3 joueurs Alpha, Bravo, Charlie, tableau « Egalite » | G-23, G-24, M.5 |
| `05-import-avec-erreurs.csv` | 5 lignes dont 3 invalides et 1 doublon | E-02 |
| `06-joueurs-windows-1252.csv` | 4 joueurs accentués encodés Windows-1252 | E-05 |
| `07-joueurs-06-poule-unique.csv` | 6 joueurs, tableau « Round Robin » | G-28, N-06 |
| `08-joueurs-sans-niveau-ni-entete.csv` | 6 lignes `Nom;Prenom` sans en-tête | E-06 |
| `09-joueurs-multi-tableaux.csv` | 6 joueurs dont 3 dans « Open » et « Loisirs » | E-07, D-12 |
| `10-export-google-forms-synthetique.csv` | Export de formulaire fictif : 63 lignes, virgule, graphies multiples, doublon, ligne vide, coordonnées | E.2 |

Joueurs du jeu 01 (tête de série → joueur) : 1 Martin Léa · 2 Bernard Nathan · 3 Dubois Jade · 4 Thomas Maël · 5 Robert Emma · 6 Richard Adam · 7 Petit Alice · 8 Durand Enzo.
Joueurs du jeu 03 : 1 Martin Léa · 2 Bernard Nathan · 3 Dubois Jade · 4 Thomas Maël · 5 Robert Emma · 6 Richard Adam · 7 Petit Alice · 8 Durand Enzo · 9 Leroy Anna · 10 Moreau Jules · 11 Simon Sarah.

## Annexe B — Commandes API (Git Bash)

```bash
BASE=http://localhost:3111
TID=<identifiant du tournoi>            # dans l'URL de l'application
# Jeton juge-arbitre
TOKEN=$(curl -s -X POST $BASE/api/t/$TID/admin/login -H 'content-type: application/json' -d '{"pin":"2468"}' | sed -E 's/.*"accessToken":"([^"]+)".*/\1/')
```

> Si la commande de jeton échoue, copier le jeton depuis `sessionStorage['tablo.referee-session']` (outils de développement, onglet Application).

| Réf. | Commande | Attendu |
| :-- | :-- | :-- |
| B-API-1 | `curl -i $BASE/api/t/$TID/admin/room` | 401 `UNAUTHORIZED` |
| B-API-2 | `curl -i -X POST $BASE/api/t/$TID/admin/matches/<matchId>/assign -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' -d '{"tableNumber":3}'` sur un match dont un joueur est déjà à une table | 409 `PLAYER_BUSY` |
| B-API-3 | même commande sur une table déjà occupée | 409 `TABLE_NOT_FREE` |
| B-API-4 | `curl -i -X POST $BASE/api/t/$TID/matches/<matchId>/submit-score -H 'content-type: application/json' -d '{"sets":[{"player1Points":11,"player2Points":5},{"player1Points":11,"player2Points":5},{"player1Points":11,"player2Points":5}]}'` deux fois | 200 puis 409 `INVALID_MATCH_STATE` |
| B-API-5 | `for i in $(seq 1 65); do curl -s -o /dev/null -w "%{http_code}\n" -X POST $BASE/api/t/$TID/matches/<matchId>/submit-score -H 'content-type: application/json' -d '{"sets":[]}'; done \| sort \| uniq -c` | 400 jusqu'à 60, puis 429 |
| B-API-6 | `curl -i -X POST $BASE/api/t/$TID/admin/brackets/<bracketId>/final-phase -H "authorization: Bearer $TOKEN"` poules non terminées | 409 `FINAL_PHASE_NOT_READY` |
| B-API-7 | `curl -i -X PUT $BASE/api/t/$TID/admin/brackets/<bracketId>/pools/<poolId>/tie-order -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' -d '{"playerIds":["0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b"]}'` | 400 `POOL_TIE_ORDER_INVALID` |
| B-API-8 | `curl -i -X POST $BASE/api/t/$TID/admin/matches/<matchId>/correct -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' -d '{"sets":[…],"confirmInvalidation":true}'` | 200 (409 sans le champ si résultats aval) |
| B-API-9 | `curl -s $BASE/api/t/$TID/live` | JSON public : tables, poules, tableaux, arbres |
| B-API-10 | `curl -N $BASE/api/t/$TID/events/public` | Flux SSE : `retry: 3000` puis battements `event: heartbeat` toutes les 15 s, événements `table-changed`, `match-changed`, `bracket-changed` |

## Annexe C — Fiche d'anomalie

| Champ | Contenu |
| :-- | :-- |
| N° de fiche | A-001 |
| Cas de test | ex. M-73 |
| Gravité | Bloquante · Majeure · Mineure · Cosmétique |
| Poste / navigateur | ex. P3 Android 14 Chrome 126 |
| Étapes pour reproduire | … |
| Résultat observé | … (capture d'écran, heure, identifiant du tournoi) |
| Résultat attendu | … |
| Journal | Copie de la console du navigateur et des dernières lignes de la fenêtre `start-api.cmd` |

## Annexe D — Synthèse d'exécution

| Chapitre | Cas | ✔ | ✘ | ⊘ | Observations |
| :-- | :-- | :-- | :-- | :-- | :-- |
| 1 Fumée | 12 | | | | |
| A Accès | 10 | | | | |
| B Création | 18 | | | | |
| C Réglages / QR | 9 | | | | |
| D Joueurs | 20 | | | | |
| E Import | 34 | | | | |
| F Tableaux | 13 | | | | |
| G Poules | 22 | | | | |
| H Salle | 20 | | | | |
| I Feuilles | 11 | | | | |
| J Mobile | 26 | | | | |
| K Validation | 16 | | | | |
| L Live | 22 | | | | |
| M Phase finale | 68 | | | | |
| N Classements / exports | 18 | | | | |
| O Transverse | 30 | | | | |

Critère de sortie proposé : 100 % des cas du chapitre 1 conformes ; aucune anomalie bloquante ou majeure ouverte ; anomalies mineures documentées.
