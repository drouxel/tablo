# Product Backlog — Logiciel de Gestion de Tournois de Tennis de Table

## 1. Vision Produit & Objectifs
Application web légère, réactive et ergonomique permettant à un Juge-Arbitre (JA) de piloter simultanément plusieurs tableaux lors d'un tournoi de tennis de table interne ou amical. Elle garantit une fluidité maximale sur l'enchaînement des matchs et une remontée des scores simplifiée via QR Code ou feuille de match papier.

---

## 2. Architecture & Contraintes Techniques
Le détail et la justification des choix sont dans `architecture-technique-tournoi-tt/07-decisions-architecturales.md`.

* **Déploiement Local-First puis Cloud :** Application conteneurisée (`Docker` / `Docker Compose`, images `amd64` et `arm64`) capable de tourner sur un PC portable ou un mini-serveur (type Raspberry Pi) sur le réseau Wi-Fi local d'un gymnase (sans accès Internet requis), tout en étant prête pour un déploiement Cloud.
* **URLs par tournoi :** toutes les routes publiques sont préfixées par l'identifiant du tournoi : `/t/{tournamentId}/admin`, `/t/{tournamentId}/table/{tableNumber}`, `/t/{tournamentId}/live`.
* **Configuration d'URL dynamique :** Utilisation d'une variable d'environnement `PUBLIC_BASE_URL` (ex. `http://192.168.1.50:3000` en local, `https://tournoi.monclub.fr` en Cloud) pour que tous les QR codes générés pointent vers le bon hôte sans modification de code.
* **Base de données :** **PostgreSQL** en local comme en Cloud (conteneur dédié dans Docker Compose). Sauvegarde et restauration par `pg_dump` / `pg_restore`, exposées par une commande documentée.
* **Temps réel :** **Server-Sent Events (SSE)**, un flux par tournoi, pour la synchronisation instantanée entre les mobiles d'arbitrage, le poste du Juge-Arbitre et l'écran d'affichage salle (`/live`). Les écritures passent par l'API REST.
* **Sécurité :**
  * Espace Juge-Arbitre (`/t/{tournamentId}/admin`) protégé par un code PIN ou mot de passe administrateur défini à la création du tournoi.
  * Routes `/t/{tournamentId}/table/{tableNumber}` (arbitrage) et `/t/{tournamentId}/live` (spectateurs) accessibles sans compte sur le réseau.

---

## 3. Modèle Conceptuel des Données

Toutes les entités ci-dessous sont rattachées à un tournoi (`tournament_id`).

| Entité | Attributs principaux | Rôle |
| :--- | :--- | :--- |
| **`Tournament`** | `id`, `name`, `date`, `table_count`, `multi_bracket_policy`, `score_entry_mode`, `admin_pin` (haché) | Configuration globale de l'événement et des ressources matérielles. |
| **`Table`** | `tournament_id`, `number`, `status` (`LIBRE`, `OCCUPEE`), `match_id` (nullable, unique : match qui l'occupe) | Ressource matérielle d'arbitrage, identifiée par son numéro dans le tournoi. |
| **`Player`** | `id`, `tournament_id`, `first_name`, `last_name`, `rating` (optionnel), `global_status` (`PRESENT`, `ABSENT`, `FORFAIT`) | Référentiel des participants du tournoi. |
| **`Bracket`** | `id`, `tournament_id`, `name` (unique dans le tournoi), `format`, `pool_size`, `qualifiers_per_pool`, `has_consolation`, `has_main_full_ranking`, `has_consolation_full_ranking`, `sets_to_win`, `points_per_set`, `exclusive_group` (optionnel, politique `EXCLUSIVE_GROUPS`), `status` (`BROUILLON`, `ACTIF`) | Définition d'un tableau (ex. Tableau A, Loisirs, Jeunes) et de ses règles sportives. |
| **`Registration`** | `player_id`, `bracket_id` | Inscription d'un joueur dans un tableau donné. |
| **`Pool`** | `id`, `bracket_id`, `name`, `position`, joueurs ordonnés par tête de série, `tie_order` (ordre choisi par le JA pour les égalités parfaites) | Poule qualificative (Poule A, Poule B...) rattachée à un tableau. |
| **`Match`** | `id`, `bracket_id`, `pool_id` (nullable), `phase` (`POOL`, `MAIN`, `CONSOLATION`), `node_key` (nullable, identifiant stable du match dans l'arbre), `round_name` (libellé du tour ou du match), `player1_id`, `player2_id`, `table_number` (nullable), `status`, `sets` (JSON : manches `{player1Points, player2Points}`), `started_at`, `submitted_at`, `finished_at`, `winner_id`, `forfeited_player_id` | Unité de jeu. Le routage du vainqueur et du perdant vers les tours suivants et les matchs de classement se déduit de la structure de l'arbre (`node_key`), il n'est pas stocké. |
| **`KnockoutEntrant`** | `bracket_id`, `tree` (`MAIN`, `CONSOLATION`), `seed_index`, `player_id`, `pool_id` (nullable) | Engagés d'un arbre dans l'ordre de tête de série ; avec la configuration, ils déterminent entièrement l'arbre. |
| **`DomainEvent`** | `id`, `tournament_id`, `type`, `payload` (JSON), `occurred_at` | Journal d'événements métier en ajout seul, écrit dans la transaction de chaque commande de match (audit ; pas de rejeu du flux SSE). |

### Cycle de vie d'un Match (`status`)
1. `EN_ATTENTE` : Match créé dans l'arbre, en attente de la qualification d'un ou deux joueurs.
2. `PRET` : Les deux joueurs sont connus, le match est éligible à l'affectation sur une table.
3. `EN_COURS` : Le match est affecté à une table (`table_number` renseigné) et est en train d'être joué.
4. `A_VALIDER` : Un score a été soumis via le formulaire QR Code et attend le contrôle du Juge-Arbitre (la table reste occupée). Le JA peut le rejeter : le match repasse `EN_COURS`, les manches sont effacées.
5. `TERMINE` : Score validé par le JA, table libérée, classement mis à jour et joueurs routés vers les matchs suivants. Un résultat `TERMINE` peut être corrigé par le JA (vainqueur recalculé ; un match forfait n'est pas corrigeable). La cascade sur les matchs aval des arbres arrive avec les tableaux intégraux (voir `05-diagrammes-comportementaux.md`).

---

## 4. Règles Métier Clés

### Règle 1 : Calcul des Poules & Départage (Goal-Average)
* **Points :** Victoire = `2 pts`, Défaite = `1 pt`, Forfait = `0 pt`.
* **Ordre de départage en cas d'égalité de points :**
  1. Confrontation directe (si égalité à 2 joueurs).
  2. Si égalité à 3 joueurs ou plus (**Goal-average particulier** sur les matchs entre joueurs à égalité uniquement) :
     * Nombre de points obtenus dans ces confrontations directes.
     * Quotient des sets ($\frac{\text{Sets gagnés}}{\text{Sets perdus}}$) dans ces confrontations directes.
     * Quotient des points ($\frac{\text{Points marqués}}{\text{Points encaissés}}$) dans ces confrontations directes.
  3. Si le goal-average particulier réduit le groupe à égalité sans le départager entièrement, la procédure est relancée sur chaque sous-groupe restant.
  4. Sinon, **goal-average général** sur l'ensemble des matchs de la poule (quotient des sets, puis quotient des points).
  5. Arbitrage / tirage au sort manuel par le Juge-Arbitre en cas d'égalité mathématique parfaite.
* Un quotient dont le dénominateur est nul est infini ; les quotients sont comparés sans division (produit en croix sur entiers).

### Règle 2 : Barrages & Exemptions des Premiers de Poule
Soit $N$ le nombre de joueurs qualifiés dans un tableau (Principal ou Consolante). Si $N$ n'est pas une puissance de 2 ($2, 4, 8, 16, 32\dots$), soit $P$ la puissance de 2 immédiatement inférieure ($P < N < 2P$) :
* **Nombre de matchs de barrage :** $B = N - P$ (impliquant $2B$ joueurs).
* **Nombre de joueurs exemptés :** $E = P - B$.
* **Règle d'attribution :** Les $E$ exemptions sont attribuées en priorité aux **1ers de poule** classés entre eux selon leur performance en poule (ratio victoires/matchs, ratio sets, ratio points). Les joueurs restants jouent les barrages en évitant les oppositions entre joueurs issus d'une même poule.

### Règle 3 : Tableau Intégral (Classement Complet de 1 à N)
* Chaque match possède deux sorties : `next_match_win_id` (vainqueur) et `next_match_lose_id` (perdant).
* **Perdants de barrages :** Reversés dans un mini-tableau/poule de classement pour attribuer les places $(P+1)$ à $N$.
* **Perdants de chaque tour (Quarts, Demis, etc.) :** Reversés dans des sous-arbres de classement dédiés (ex. perdants des Quarts $\rightarrow$ demi-finales places 5-8 $\rightarrow$ finales 5-6 et 7-8) jusqu'à obtenir un rang unique pour chaque participant.

---

## 5. Structure du Backlog

* **`epic-01-parametrage-et-joueurs/`** : Configuration du tournoi, impression des QR codes de tables, gestion des joueurs et multi-inscriptions.
* **`epic-02-moteur-tableaux-et-algorithmes/`** : Paramétrage des tableaux, génération des poules, goal-average, barrages, exemptions et tableaux intégraux.
* **`epic-03-poste-juge-arbitre/`** : File d'attente intelligente, détection des conflits joueurs multi-tableaux, affectation aux tables et feuilles de match.
* **`epic-04-arbitrage-et-scores/`** : Interface mobile QR code de table, règles de validation de sets, validation/correction/rejet par le JA.
* **`epic-05-affichage-live-et-classements/`** : Écran géant temps réel (`/live`) et export du classement intégral final.
