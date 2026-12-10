# 7. Journal des Décisions Architecturales (ADR)

Chaque décision est numérotée, datée et remplacée (jamais réécrite) si elle évolue.
Statut : `Acceptée` = validée ensemble ; `Proposée` = recommandation à confirmer.

## ADR-001 — TypeScript full-stack en monorepo `pnpm` — Acceptée
* **Contexte :** équipe d'une personne ; validation des sets exigée côté client **et** serveur (règles de gestion du score mobile) ; priorité au code partagé.
* **Décision :** un seul langage (TypeScript `strict`) et un monorepo `pnpm workspaces`.
* **Alternative écartée :** backend .NET (EF Core + Dapper). Perte du package de règles partagé, double toolchain, double CI.
* **Structure cible :**
  * `packages/domain` : règles pures (poules, départage, arbres, routage, validation des sets). Zéro dépendance.
  * `packages/application` : cas d'usage et ports. Dépend de `domain` uniquement.
  * `packages/contracts` : schémas `zod` des DTO REST et des événements SSE, partagés API ↔ web.
  * `apps/api` : adaptateurs entrants (HTTP, SSE) et sortants (PostgreSQL), composition root.
  * `apps/web` : application Angular.

## ADR-002 — Fastify avec composition root manuelle — Acceptée
* **Décision :** Fastify comme serveur HTTP/SSE. Les dépendances sont câblées à la main dans `apps/api/src/composition-root.ts` : adaptateurs sortants, cas d'usage, routes.
* **Règles :**
  * Aucun conteneur d'injection, aucun décorateur, dans aucun package.
  * `domain` et `application` n'importent jamais `fastify`.
  * Les routes valident entrées et sorties avec les schémas `zod` de `packages/contracts`.
  * La session du juge-arbitre (PIN) est un hook Fastify (`onRequest`) appliqué aux routes d'administration.
* **Alternative écartée :** NestJS (plus de structure imposée, mais décorateurs, jetons `Symbol` pour les ports et démarrage plus lourd sur Raspberry Pi).

## ADR-003 — PostgreSQL uniquement, accès par Kysely — Acceptée
* **Décision :** PostgreSQL en local comme en Cloud. Plus de SQLite : un seul dialecte, un seul jeu de migrations.
* **Accès aux données :** Kysely (requêtes typées, SQL maîtrisé pour les projections `/live`), migrations via le `Migrator` de Kysely.
* **Conséquences :**
  * Docker Compose : `api` + `postgres` (image `arm64` pour Raspberry Pi).
  * Sauvegarde par `pg_dump` (plus de copie de fichier unique) : prévoir une commande d'export/import documentée.
  * L'abstraction « `DATABASE_URL` seule bascule SQLite ↔ PostgreSQL » est supprimée.

## ADR-004 — Multi-tenant-ready sans Redis — Acceptée
* **Décision :** toutes les entités portent un `tournamentId`. Les routes publiques sont préfixées : `/t/:tournamentId/table/:tableNumber`, `/t/:tournamentId/live`, `/t/:tournamentId/admin`.
* **QR codes :** `PUBLIC_BASE_URL` + `/t/{tournamentId}/table/{tableNumber}`.
* **Multi-instances :** pas de Redis. Le `RealtimeEventBusPort` est implémenté en mémoire ; l'adaptateur multi-nœuds, si besoin, utilisera PostgreSQL `LISTEN/NOTIFY`.

## ADR-005 — Temps réel par SSE — Acceptée
* **Décision :** un flux SSE par tournoi, écritures par REST.
* **Reconnexion :** `Last-Event-ID` ; en cas de trou d'événements, le client recharge un snapshot REST.
* **Alternative écartée :** Socket.io / WebSocket (bidirectionnel non requis).

## ADR-006 — Agrégat `Tournament` et concurrence par verrou de ligne — Acceptée
* **Constat :** une validation de score modifie plusieurs matchs, la table et le classement ; la détection « joueur occupé » traverse les tableaux.
* **Décision :** la frontière de cohérence est le tournoi. Chaque commande s'exécute dans une transaction qui verrouille la ligne du tournoi (`SELECT … FOR UPDATE`).

## ADR-007 — Résultats = source de vérité, états dérivés, correction en cascade — Acceptée
* **Décision :** seuls les résultats de matchs sont persistés comme vérité. Classements de poule et routage des joueurs sont calculés par des fonctions pures et rejouables.
* **Correction d'un match `TERMINE` :** recalcul des matchs aval ; refus si un match aval est `EN_COURS` ou `A_VALIDER` ; confirmation explicite du juge-arbitre si un match aval est `TERMINE`.
* **Journal :** table d'événements métier en ajout seul (audit, rejeu). Pas d'event sourcing complet.
* **Machine à états :** transitions et gardes de correction ajoutées au fichier 05.

## ADR-008 — Angular, trois points d'entrée — Acceptée
* **Décision :** Angular (signals, composants standalone, `@angular/cdk` pour le glisser-déposer des poules, RxJS pour le flux SSE).
* **Contrainte :** `/t/:id/table/:n` est ouvert sur mobile via QR code. Chargement différé par route, mode `zoneless`, budget de bundle initial contrôlé par `angular.json` (avertissement à 285 ko, erreur à 305 ko, en taille brute). Le bundle initial mesure 278 ko bruts (75 ko Brotli) après les écrans joueurs, tableaux, salle, live et classements ; la route de saisie mobile ajoute 54 ko bruts (17,5 ko Brotli) et le glisser-déposer (`@angular/cdk`, 77 ko bruts) n'est chargé que par la page d'un tableau.
* **Package partagé :** `domain` et `contracts` consommés tels quels par Angular. Les schémas de `contracts` utilisent `zod/mini` avec des imports nommés (règle ESLint) : l'espace de noms `z` ou le paquet `zod` complet ajoutaient environ 380 ko bruts au chunk de la route de saisie mobile, qui passe de 401 ko à 18 ko.
* **Prérequis :** Angular 22 impose Node.js ≥ 24.15.

## ADR-009 — Tests — Acceptée
* **Unitaires :** Vitest sur `domain` et `application`.
* **Intégration :** PGlite (PostgreSQL en WASM, sans Docker) pour la majorité des tests de repositories et de transactions ; Testcontainers PostgreSQL pour un petit nombre de tests de contrat (verrous, `LISTEN/NOTIFY`).
* **Front Angular :** Vitest, même configuration de couverture que le reste du monorepo ; seuil de 80 % sur services, stores et validateurs, templates et composants de pure présentation exclus.
* **E2E :** Playwright.

## ADR-010 — Authentification du juge-arbitre par JWT — Acceptée
* **Décision :** `POST /api/t/:tournamentId/admin/login` avec le PIN retourne un JWT signé (HS256, bibliothèque `jose`) portant `sub = referee`, `tid` (tournoi) et `pv` (version du PIN). Le client l'envoie en `Authorization: Bearer`.
* **Vérification :** hook `preHandler` Fastify sur le groupe de routes d'administration (cas d'usage `authorizeReferee`) : signature, expiration, `tid` identique au tournoi de la route, `pv` identique à la version courante du PIN (changer le PIN invalide tous les jetons).
* **PIN :** haché `argon2id` (`@node-rs/argon2`, binaires précompilés linux `arm64` et `musl`) ; limitation des tentatives par IP et par tournoi (`@fastify/rate-limit`, 10 par minute) ; création de tournoi limitée à 20 par minute et par IP.
* **Paramètres :** durée de vie 12 h sans refresh ; stockage dans `sessionStorage` (survit au rechargement, disparaît à la fermeture de l'onglet) ; secret de signature lu depuis `JWT_SECRET`, sinon généré au premier démarrage et persisté en base.
* **Flux SSE :** deux flux distincts. `/api/t/:id/events/public` (tables, scores publics) utilise `EventSource` natif pour `/live` et `/table`. `/api/t/:id/events/admin` (scores à valider, conflits) est lu par `fetch` en streaming car `EventSource` n'envoie pas d'en-tête `Authorization` ; `Last-Event-ID` est renvoyé à la main.
* **Alternative écartée :** cookie de session `httpOnly` (plus simple pour SSE, écarté par choix).

## ADR-011 — Création de tournoi libre, protection optionnelle — Acceptée
* **Décision :** la création est libre par défaut. Si `INSTANCE_CREATION_KEY` est définie, la création exige cette clé.

## ADR-012 — Identifiant de tournoi : UUID v7 — Acceptée
* **Décision :** clé primaire et segment d'URL `:tournamentId` en UUID v7.
* **Conséquence :** URLs et QR codes plus longs. Prévoir un niveau de correction d'erreur adapté et une mise en page d'étiquette qui coupe proprement l'URL en clair sous le QR code.

## ADR-013 — Impression et export — Acceptée
* **QR codes et feuilles de match :** vues imprimables en `@media print`, QR générés dans le navigateur.
* **Classement final :** fichier PDF téléchargeable généré dans le navigateur avec `pdfmake` ; chargé en différé depuis la zone d'administration uniquement (aucun impact sur le budget de `/table`). Polices embarquées dans le bundle pour le fonctionnement hors-ligne.
* **CSV :** généré côté navigateur à partir des données du classement déjà chargées (même source que le PDF).

## ADR-014 — Départage : relance sur le sous-groupe restant — Acceptée (validée par le product owner)
* **Décision :** pour un groupe à égalité de points, le goal-average particulier (points, quotient des sets, quotient des points dans le sous-groupe) classe le groupe en classes d'équivalence. Pour deux joueurs, il se réduit à la confrontation directe. Toute classe de plus d'un joueur, plus petite que le groupe, est départagée en relançant la procédure sur elle seule. Si une classe est égale au groupe entier (aucun progrès), on applique le goal-average général (sets puis points sur toute la poule). Une égalité persistante est signalée au juge-arbitre.

## ADR-015 — Ordre de livraison en tranches verticales — Acceptée
| # | Tranche | US |
| :--- | :--- | :--- |
| 0 | Squelette : monorepo, CI, garde-fous de dépendances, Docker Compose (api + postgres), shell Angular, migrations Kysely, harnais PGlite, flux SSE de test (livrée) | — |
| 1 | Tournoi, tables, PIN/JWT, impression des QR codes (livrée) | 1.1, 1.2 |
| 2 | Moteur de poules en test d'abord : serpentin, classement, départage récursif (livrée, domaine pur) | 2.2 (calcul), 2.3 |
| 3 | Joueurs, inscriptions, tableau paramétré, poules générées (livrée) | 1.3, 2.1, 2.2 |
| 4 | Cycle de vie des matchs en poules : file d'attente, tables, score mobile, validation, correction (livrée) | 3.1, 3.2, 4.1, 4.2 |
| 5 | Écran live (livrée) | 5.1 |
| 6 | Barrages, tableaux intégraux, classement final et exports (livrée) | 2.4, 5.2 |
| 7 | Import des inscriptions depuis un export de formulaire (livrée) | 1.3 |

## ADR-016 — Direction artistique Tablo et système de design — Acceptée
* **Décision :** le produit s'appelle **Tablo**. Les packages du monorepo sont publiés sous le scope `@tablo/*` (`@tablo/domain`, `@tablo/application`, `@tablo/contracts`, `@tablo/api`, `@tablo/web`).
* **Système de design :** tokens en propriétés CSS personnalisées dans un fichier unique (`apps/web/src/styles/tokens.css`), thèmes clair et sombre par `[data-theme]`, aucun code couleur en dur dans les composants.
* **Hors-ligne :** polices embarquées via `@fontsource` (Geist, Barlow Condensed, Geist Mono), jamais depuis Google Fonts ; icônes Lucide importées une à une.
* **Contrastes :** vérifiés par un test automatisé sur les deux thèmes.
* **Détail :** `08-direction-artistique.md`.

## ADR-017 — Le backlog fait foi sur la DA : saisie des manches, pas de pointage en direct — Acceptée
* **Décision :** le score est saisi manche par manche en fin de match (US 4.1). Le pointage point par point, l'indicateur de service, l'onglet « Mes matchs », la navigation « Litiges » et le numéro de licence sont retirés de la DA.
* **Conséquences :** aucun modèle de points ni de service ; `Match.scores` ne contient que des manches. L'accès `/t/:id/table/:n` reste anonyme. La vue spectateur garde trois onglets mobiles : Tables, Poules, Tableaux.
* **Détail :** tableau d'arbitrage dans `08-direction-artistique.md`.

## ADR-018 — Moteur de poules : choix d'implémentation — Acceptée
* **Répartition :** le nombre de poules est `⌊M/K⌋` ou `⌈M/K⌉`, celui qui donne des poules de 3 ou 4 joueurs ; les plus grandes poules sont nommées en premier. Aucune répartition n'existe pour moins de 3 joueurs ni pour 5 joueurs (`PoolGenerationError`).
* **Serpentin :** têtes de série réparties 1re à dernière poule puis en sens inverse, en sautant les poules complètes. À niveau égal, ou sans niveau, l'ordre est tiré avec une source aléatoire injectée (tests déterministes).
* **Ajustement manuel :** un joueur peut changer de poule tant que la poule d'origine garde au moins 2 joueurs ; la poule d'arrivée reste ordonnée par tête de série.
* **Calendrier :** poule de 3 et de 4 selon l'US 2.2 ; autres tailles par tables tournantes.
* **Points de match :** victoire 2, défaite 1, forfait 0. Un match perdu par forfait ne compte aucune manche ni aucun point dans les quotients.
* **Quotients :** couples d'entiers comparés par produit en croix ; `x/0` vaut l'infini, `0/0` vaut zéro.
* **Égalité parfaite :** signalée dans `unresolvedTies` avec un rang partagé ; l'ordre choisi par le juge-arbitre (`manualTieOrder`) la tranche. Sur une poule incomplète, classement et égalités sont provisoires (`isPoolComplete`).
* **Périmètre :** domaine pur dans `packages/domain/src/pools`, couverture 100 %. Aucune route, persistance ni écran avant la tranche 3.

## ADR-019 — Module compétition : unité de travail et règles de cohérence — Acceptée
* **Unité de travail :** `TournamentUnitOfWorkPort.execute(tournamentId, work)` ouvre une transaction, verrouille la ligne du tournoi (`SELECT … FOR UPDATE`, ADR-006) et fournit des dépôts liés à cette transaction. Toutes les commandes joueurs, tableaux et poules passent par elle ; les requêtes de lecture utilisent des dépôts hors transaction.
* **Identifiants :** UUID v7 pour toutes les entités, générés par `IdGeneratorPort`.
* **Inscriptions :** modifiables seulement sur un tableau `BROUILLON` ; toute modification (inscription, désinscription, import, suppression d'un joueur, changement de configuration du tableau) supprime les poules générées. Les doublons de noms sont refusés à l'import et autorisés à la saisie manuelle.
* **Poules :** générées à partir des seuls joueurs `PRESENT` ; les matchs de poule sont créés au statut `PRET` dans l'ordre du calendrier. Le format `TABLEAU_DIRECT` n'a pas de poules (son arbre est généré en tranche 6). « Valider les poules » passe le tableau à `ACTIF` et le fige.
* **Forfait :** `planForfeitCascade` (domaine pur) attribue aux adversaires tous les matchs non terminés du joueur (`PRET`, `EN_COURS`, `A_VALIDER`) ; les tables occupées sont libérées (ADR-020).
* **Persistance :** tables `players`, `brackets` (unicité `(tournament_id, name_key)`), `bracket_registrations`, `pools`, `pool_players`, `matches`.

## ADR-020 — Cycle de vie des matchs : tables, temps réel par audience, journal — Acceptée
* **Cycle de vie :** fonctions pures dans `packages/domain/src/matches` ; toute transition illégale lève `InvalidMatchStateTransitionError` (409 `INVALID_MATCH_STATE`). Le score est validé par `findMatchScoreViolations` (manches valides, écart de 2 points, nombre de manches gagnantes) ; les violations sont renvoyées en codes (`INVALID_SET:n:code`).
* **Affectation :** ordre des contrôles : match `PRET` → table existante et libre → aucun des deux joueurs déjà sur une autre table (`PLAYER_BUSY` avec la liste des joueurs occupés). L'occupation d'une table est portée par `tournament_tables.match_id` (unique) et la cohérence statut/table d'un match par la contrainte `matches_table_matches_status`. Un match `A_VALIDER` garde sa table jusqu'à la validation.
* **File d'appel :** calculée à la lecture (`buildCallQueue`) ; ordre du tableau ou plus long repos (fin du dernier match non forfait). Un match dont un joueur est occupé reste visible mais verrouillé.
* **Score :** saisi manche par manche (ADR-017) par le joueur depuis `/t/:id/table/:n` ou `/t/:id/match/:matchId` (QR de la feuille de match), sans authentification, limité en débit. Refusé (`SCORE_ENTRY_DISABLED`) si le tournoi est en mode `PAPER_SHEET`. Seul le juge-arbitre valide, rejette (retour `EN_COURS`, manches effacées), corrige ou saisit directement (`validate` avec manches depuis `EN_COURS`). Un match forfait n'est pas corrigeable.
* **Correction :** recalcule le vainqueur, conserve `finished_at`. Pas de cascade en poules (aucun match aval) ; la cascade des arbres arrive en tranche 6.
* **Forfait :** `planForfeitCascade` couvre `PRET`, `EN_COURS` et `A_VALIDER` ; la réponse ne porte plus que `awardedMatchCount`.
* **Temps réel :** les événements sont des signaux (`table-changed`, `match-changed` publics ; `room-changed`, `score-submitted` réservés), le client recharge par GET. Chaque événement porte une audience `PUBLIC` ou `ADMIN` ; le flux public ne relaie que `PUBLIC`, le flux `GET /api/t/:id/events/admin` (Bearer, lu par `fetch` en flux) relaie les deux. Publication après validation de la transaction ; pas de rejeu `Last-Event-ID`.
* **Journal :** table append-only `domain_events` écrite dans la transaction de chaque commande de match (piste d'audit, non rejouée).
* **API :** publique `GET …/tables/:n/active-match`, `GET …/matches/:id`, `POST …/matches/:id/submit-score` ; administrateur `GET …/admin/room`, `POST …/admin/matches/:id/{assign,unassign,move,reject-score,validate,correct,forfeit}`.
* **Feuilles de match :** page imprimable `/t/:id/admin/feuilles-de-match` ; le QR de la feuille `HYBRID` pointe vers la page match publique.

## ADR-021 — Écran live : instantané public et rafraîchissement par signal — Acceptée
* **Instantané :** `GET /api/t/:id/live`, public, en lecture seule. Il renvoie l'horloge du serveur (`generatedAt`), les tables avec leur match en cours ou à valider, les poules des tableaux `ACTIF` (classement provisoire calculé à la lecture par `rankPool`, résultats de chaque match) et l'avancement de chaque tableau. Aucun score en attente de validation n'est exposé : une table `A_VALIDER` s'affiche « Score en validation ».
* **Temps réel :** même schéma que l'ADR-020 : les événements publics `table-changed`, `match-changed` et le nouvel événement `bracket-changed` (publié au lancement d'un tableau) sont des signaux ; le client refait le GET (coalescé, une requête en vol à la fois) et le refait à chaque retour de connexion, ce qui resynchronise l'écran après une coupure sans rechargement.
* **Appels récents :** un match est « nouveau » pendant 2 minutes (`LIVE_RECENT_CALL_DURATION_MILLISECONDS`) ; l'ancienneté se mesure avec l'horloge du serveur (`generatedAt` − `startedAt`), pas celle de l'écran.
* **Vues et carrousel :** trois vues (Tables, Poules, Tableaux) ; navigation manuelle par onglets, carrousel automatique (intervalle `?intervalle=N`, 15 s par défaut, 5 à 120 s) actif par défaut sur grand écran, qui saute les vues vides. La vue Tableaux affiche l'avancement de chaque tableau et, depuis la tranche 6, ses arbres graphiques (ADR-022).
* **Égalités :** le classement signale une égalité parfaite non tranchée (`isTieUnresolved`) ; l'ordre choisi par le juge-arbitre est enregistré depuis la tranche 6 (ADR-022).

## ADR-022 — Phase finale : arbres déterministes, cascade de correction, classement et exports — Acceptée
* **Structure pure :** `buildKnockoutStructure({ tree, entrantCount, hasFullRanking })` (`packages/domain/src/knockout`) est une fonction de la seule taille de l'arbre. Soit P la plus grande puissance de 2 ≤ N : B = N − P barrages (le barrage j oppose les têtes de série E + j et N − 1 − j), E = P − B exemptés placés au tour de P selon le placement standard (1 contre P, 4 contre 5...). Les clés de nœud (`MAIN/R4/1`, `MAIN/B/2`, `MAIN/L8/R4/1`) sont stables.
* **Tableau intégral :** récursif. Les perdants d'un tour jouent un sous-arbre de classement pour les places suivantes ; les perdants de barrage forment un groupe de B joueurs pour les places P + 1 à N. Chaque joueur reçoit une place unique. Le nombre de matchs dépasse N − 1 (11 engagés : 17 matchs ; sans tableau intégral : 10). Sans tableau intégral, les perdants d'un tour partagent un intervalle de places (« 5e–8e »).
* **Qualification :** chaque poule fournit ses `qualifiersPerPool` premiers au Principal, les autres à la Consolante (si activée, 2 joueurs au moins). Ordre de tête de série global : rang de poule, puis ratio victoires/matchs, ratio de manches, ratio de points (produit en croix sur entiers). Les exemptés sont les mieux classés ; les barrages évitent d'opposer deux joueurs d'une même poule quand c'est possible (échanges déterministes, jamais d'erreur).
* **Génération :** `POULES_PUIS_TABLEAU` à la demande (« Générer le tableau final ») quand toutes les poules sont terminées et sans égalité parfaite non tranchée ; `TABLEAU_DIRECT` au lancement du tableau (joueurs présents par tête de série, sans tableau intégral ni consolante) ; `POULE_UNIQUE` sans arbre (classement de poule). L'annulation est possible tant qu'aucun match n'a été joué ou commencé (les forfaits automatiques ne comptent pas). Une fois l'arbre généré, les poules sont gelées : corriger un résultat de poule ou l'ordre d'une égalité exige d'annuler d'abord le tableau final.
* **Égalités parfaites :** l'ordre choisi par le juge-arbitre est enregistré (`pools.tie_order`) et passé à `rankPool` (`manualTieOrder`).
* **Persistance :** les matchs d'arbre sont des lignes de `matches` (`phase` `MAIN` ou `CONSOLATION`, `node_key`, `round_name`) ; les engagés sont dans `knockout_entrants` (arbre, index de tête de série, joueur, poule). Le routage (`next_match_win_id`, `next_match_lose_id` du backlog) n'est pas stocké : il se déduit de la structure (ADR-007), donc la même entrée donne toujours le même arbre.
* **Propagation :** après chaque validation, correction ou forfait d'un match d'arbre, `synchronizeKnockoutTrees` recalcule joueurs et statuts de tout l'arbre : les vainqueurs et perdants avancent (`EN_ATTENTE` → `PRET`), les résultats devenus incohérents sont effacés, et les forfaits en chaîne sont attribués (un joueur au statut `FORFAIT` perd tout match prêt, y compris ceux qu'il atteint plus tard).
* **Correction en cascade :** `planKnockoutCorrection` ne s'applique que si le vainqueur change (une correction de score seule n'a aucun effet aval). Un match aval `EN_COURS` ou `A_VALIDER` dont les joueurs changeraient refuse la correction (409 `CORRECTION_BLOCKED`, avec la liste) ; des résultats aval `TERMINE` exigent une confirmation explicite (409 `CORRECTION_NEEDS_CONFIRMATION`, puis `confirmInvalidation: true`) et sont effacés en cascade. Un match perdu par forfait reste non corrigeable.
* **Classement :** `GET …/admin/brackets/:id/ranking` et `GET …/admin/rankings`. Une section par arbre (« Tableau principal », « Consolante »), « Non qualifiés » (places partagées après les arbres) ou « Poule » ; les places sont des intervalles (`placeFrom`, `placeTo`). Le classement se recalcule à chaque lecture : une correction se reflète aussitôt.
* **Exports :** CSV (UTF-8 avec BOM, séparateur `;`) et PDF générés dans le navigateur, sans dépendance ni réseau (écrivain PDF 1.4 maison, polices de base, encodage WinAnsi), par tableau et pour tout le tournoi.
* **Écran live :** chaque tableau expose ses arbres (`trees`) ; la vue Tableaux les dessine, le carrousel compte une étape par tableau ayant un arbre.

## ADR-023 — Import des inscriptions : adaptateur côté navigateur, API en lignes structurées — Acceptée
* **Constat :** les inscriptions arrivent par des formulaires (Google Forms). L'export (CSV à virgule, colonnes horodateur, coordonnées, présence, valeurs de tableau saisies à la main sous plusieurs graphies, lignes vides, doublons) ne ressemble pas au format `Nom;Prenom;Niveau;Tableaux` et était rejeté en entier.
* **Format :** le CSV (ou le texte tabulé d'un copier-coller depuis Google Sheets) reste le format d'entrée. XLSX est écarté (il exigerait une bibliothèque d'archive et n'apporte rien : Forms et Sheets exportent du CSV) ; l'API Google Sheets est écartée (internet et authentification, contraire au fonctionnement hors ligne en gymnase).
* **Adaptateur dans le navigateur :** fonctions pures du domaine (`parseDelimitedText`, `suggestColumnRoles`, `groupBracketValues`, `buildFormImport`), testées sur un jeu synthétique qui reproduit les défauts d'un vrai export. Étapes de l'assistant : source, correspondance des colonnes, correspondance des valeurs de « tableau », aperçu corrigeable. Séparateur, en-tête et encodage sont détectés (UTF-8, repli Windows-1252) ; les cellules entre guillemets peuvent contenir des retours à la ligne.
* **Règles métier :** la colonne de présence est ignorée (la présence se contrôle dans l'application, statut du joueur) ; téléphone, courriel et horodateur ne sont jamais lus ni envoyés (minimisation des données) ; deux lignes de même nom et prénom (insensible à la casse, aux accents et aux espaces) donnent un seul joueur : la première est gardée, les suivantes sont signalées, avec une mention quand elles inscrivaient à d'autres tableaux ; les lignes vides sont ignorées ; une ligne peut être écartée dans l'aperçu.
* **Valeurs de tableau :** regroupées par clé normalisée puis par proximité (distance de Damerau-Levenshtein bornée par la longueur), proposées vers les tableaux existants ; chaque groupe reçoit un choix (tableau existant ou pas d'inscription). L'assistant ne crée pas de tableau : sa configuration sportive relève de l'US 2.1.
* **Mémoire :** la correspondance est mémorisée dans le navigateur par structure de formulaire (signature des titres de colonnes) : le même formulaire d'une édition à l'autre saute à l'aperçu.
* **API :** `POST /api/t/:id/admin/players/import` reçoit des lignes structurées (`rows`, avec le numéro de ligne du fichier d'origine) et non plus du texte CSV ; l'import reste « tout ou rien » et les erreurs serveur citent la ligne du fichier. Le lecteur CSV du serveur (`parsePlayerCsv`) est supprimé.
* **Limites :** pas d'édition de cellule dans l'aperçu (écarter la ligne et corriger dans Joueurs) ; un nom complet est coupé au premier espace ; une cellule multi-tableaux est séparée par virgule ou point-virgule ; pas de colonnes « une par tableau ».

## Points ouverts
* Remplacer les valeurs de tokens dérivées par l'export du fichier de design ; vectoriser le logotype depuis Geist Bold.
