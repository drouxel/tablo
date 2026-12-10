# 5. Diagrammes Comportementaux de Référence

Tout ajout d'une nouvelle entité à cycle de vie ou d'un nouveau flux applicatif doit être documenté dans ce fichier via des diagrammes **Mermaid** à jour.

## A. Machine à États d'un Match (`MatchStateMachine`)

Ce diagramme définit les transitions légales de l'entité `Match` et les gardes métier associées. Toute tentative de transition non autorisée lève `InvalidMatchStateTransitionError` (HTTP 409 `INVALID_MATCH_STATE`). Implémentation : `packages/domain/src/matches/match-lifecycle.ts`. Les états `EN_COURS` et `A_VALIDER` occupent une table (`table_number` renseigné, contrainte de base `matches_table_matches_status`) ; `A_VALIDER` la garde jusqu'à la validation. Les transitions liées aux arbres (`EN_ATTENTE`, invalidation en cascade) sont portées par `synchronizeKnockoutTrees` et `planKnockoutCorrection` (ADR-022) ; les poules n'ont pas de match aval et sont gelées une fois la phase finale générée.

```mermaid
stateDiagram-v2
    [*] --> EN_ATTENTE : Création dans l'arbre (joueurs non encore connus)
    [*] --> PRET : Création en poule ou 1er tour direct (2 joueurs connus)

    EN_ATTENTE --> PRET : Qualification des 2 adversaires (next_match_win / lose)

    PRET --> EN_COURS : Affectation à une table LIBRE (table_number attribué)
    EN_COURS --> PRET : Annulation de l'appel par le JA (table libérée)

    EN_COURS --> A_VALIDER : Soumission d'un score valide via QR Code
    A_VALIDER --> EN_COURS : Rejet du score par le JA (score effacé)

    EN_COURS --> TERMINE : Saisie directe et validation par le JA (mode Papier)
    A_VALIDER --> TERMINE : Validation (ou correction + validation) par le JA

    PRET --> TERMINE : Déclaration forfait (WO) d'un joueur
    EN_COURS --> TERMINE : Déclaration forfait (WO) en cours de match (table libérée)
    A_VALIDER --> TERMINE : Déclaration forfait (WO) avant validation (table libérée)

    TERMINE --> TERMINE : Correction du score par le JA (mêmes adversaires, vainqueur recalculé ; hors forfait)
    TERMINE --> PRET : Invalidation en cascade (arbres : un adversaire amont change, 2 joueurs encore connus)
    TERMINE --> EN_ATTENTE : Invalidation en cascade (arbres : un adversaire n'est plus connu)
    PRET --> EN_ATTENTE : Un adversaire amont est invalidé

    TERMINE --> [*] : Table libérée + Recalcul classement + Routage joueurs suivants
```

Gardes de la correction d'un match `TERMINE` :
* Si aucun match aval n'est `EN_COURS`, `A_VALIDER` ou `TERMINE`, la correction est appliquée directement.
* Si un match aval est `TERMINE`, la correction n'est appliquée qu'après confirmation explicite du JA, qui invalide alors les résultats aval concernés.
* Si un match aval est `EN_COURS` ou `A_VALIDER`, la correction est refusée tant que ce match n'est pas annulé ou terminé.

## B. Diagramme de Séquence : Appel, Soumission Mobile & Validation Juge-Arbitre

Du poste juge-arbitre qui affecte un match à une table jusqu'à la validation. Les événements SSE sont des signaux : les clients rechargent ensuite l'état par GET (ADR-020).

```mermaid
sequenceDiagram
    autonumber
    actor JA as Poste Juge-Arbitre (/admin/salle)
    actor Joueur as Joueur (mobile, /t/T1/table/4)
    participant API as Routes REST & SSE (Fastify)
    participant UoW as TournamentUnitOfWork
    participant Domain as Domaine (matches)
    participant Repo as Dépôts transactionnels
    participant Bus as RealtimeEventBus

    JA->>API: POST /api/t/T1/admin/matches/M42/assign { tableNumber: 4 }
    API->>UoW: execute(T1, assignMatchToTable)
    UoW->>Repo: SELECT … FOR UPDATE sur le tournoi
    UoW->>Domain: assignToTable (PRET exigé), table libre, findBusyPlayers
    UoW->>Repo: save(M42 EN_COURS, table 4), occupy(4), journal
    UoW-->>API: transaction validée
    API->>Bus: publish(table-changed, match-changed : PUBLIC ; room-changed : ADMIN)
    API-->>JA: 200 match, ou 409 PLAYER_BUSY / TABLE_NOT_FREE

    Joueur->>API: GET /api/t/T1/tables/4/active-match
    API-->>Joueur: match EN_COURS, manches à gagner, points par manche
    Joueur->>API: POST /api/t/T1/matches/M42/submit-score { sets }
    API->>UoW: execute(T1, submitMatchScore)
    UoW->>Domain: findMatchScoreViolations puis submitScore (EN_COURS exigé)
    UoW->>Repo: save(M42 A_VALIDER, sets, submitted_at), journal
    API->>Bus: publish(table-changed, match-changed : PUBLIC ; score-submitted, room-changed : ADMIN)
    Bus-->>JA: SSE admin : alerte « Score à valider Table 4 »
    API-->>Joueur: 200 ou 400 INVALID_MATCH_SCORE / 403 SCORE_ENTRY_DISABLED

    alt le juge-arbitre valide, avec ou sans correction des manches
        JA->>API: POST …/matches/M42/validate { sets? }
        API->>UoW: execute(T1, validateMatch)
        UoW->>Domain: completeMatch (vainqueur déterminé)
        UoW->>Repo: save(M42 TERMINE, finished_at), release(4), journal
        API->>Bus: publish(table-changed, match-changed, room-changed)
        Bus-->>Joueur: SSE public : table 4 libre, écran en attente
    else le juge-arbitre rejette le score
        JA->>API: POST …/matches/M42/reject-score
        UoW->>Repo: save(M42 EN_COURS, sets effacés)
        Bus-->>Joueur: SSE public : saisie de nouveau possible
    end
```

## C. Diagramme de Séquence : Correction d'un Résultat Terminé

```mermaid
sequenceDiagram
    autonumber
    actor JA as Poste Juge-Arbitre (/admin)
    participant API as Routes REST (Fastify)
    participant UoW as TournamentUnitOfWork
    participant Domain as planKnockoutCorrection (Domaine)
    participant Repo as Dépôts transactionnels
    participant Bus as RealtimeEventBus

    JA->>API: POST /api/t/T1/admin/matches/M42/correct { sets }
    API->>UoW: execute(T1, correctMatchResult)
    UoW->>Domain: correctResult (vainqueur recalculé)
    alt match de poule et phase finale générée
        UoW-->>API: refus
        API-->>JA: 409 FINAL_PHASE_ALREADY_GENERATED
    else vainqueur inchangé
        UoW->>Repo: save(M42 corrigé), aucun effet aval
    else un match aval EN_COURS ou A_VALIDER change de joueurs
        UoW-->>API: refus
        API-->>JA: 409 CORRECTION_BLOCKED { blockingMatches }
    else des matchs aval TERMINE sont invalidés et non confirmés
        UoW-->>API: refus
        API-->>JA: 409 CORRECTION_NEEDS_CONFIRMATION { invalidatedMatches }
        JA->>API: POST …/correct { sets, confirmInvalidation: true }
    end
    UoW->>Repo: save(M42 corrigé), synchronizeKnockoutTrees (joueurs, statuts, résultats effacés), journal
    API->>Bus: publish(match-changed, table-changed : PUBLIC ; room-changed : ADMIN)
    API-->>JA: 200 match corrigé
```

## D. Diagramme de Séquence : Création de Tournoi, Connexion et Accès Administrateur

```mermaid
sequenceDiagram
    autonumber
    actor JA as Juge-arbitre (navigateur)
    participant API as Routes REST (Fastify)
    participant UseCase as Cas d'usage (Application)
    participant Repo as TournamentRepository
    participant Hasher as PinHasher (argon2id)
    participant Tokens as AccessTokenService (JWT)

    JA->>API: GET /api/instance
    API-->>JA: { isCreationKeyRequired }
    JA->>API: POST /api/tournaments (configuration, PIN, clé de création si requise)
    API->>API: Vérifie la clé de création et la limitation de débit
    API->>UseCase: createTournament(commande)
    UseCase->>UseCase: Valide la configuration et le PIN (règles du domaine)
    UseCase->>Hasher: hash(PIN)
    UseCase->>Repo: createWithTables(tournoi, tables 1..N LIBRE) dans une transaction
    UseCase->>Tokens: issue(tournamentId, version du PIN = 1)
    API-->>JA: 201 { tournamentId, accessToken, expiresAt }

    Note over JA, API: Plus tard, ou depuis un autre poste
    JA->>API: POST /api/t/{id}/admin/login { pin } (limité par IP et par tournoi)
    API->>UseCase: loginReferee(id, pin)
    UseCase->>Repo: findById(id)
    UseCase->>Hasher: verify(pin, hash)
    UseCase->>Tokens: issue(id, version du PIN)
    API-->>JA: 200 { accessToken, expiresAt }

    JA->>API: GET /api/t/{id}/admin/tournament (Authorization: Bearer)
    API->>UseCase: authorizeReferee(id, jeton)
    UseCase->>Tokens: verify(jeton) : signature, expiration, tournoi
    UseCase->>Repo: findById(id) : version du PIN identique
    API-->>JA: 200 configuration, tables, URL de base des QR codes
```

## E. Cycle de vie d'un Tableau (`BracketStatus`)

```mermaid
stateDiagram-v2
    [*] --> BROUILLON : Création du tableau
    BROUILLON --> BROUILLON : Inscriptions, modification, génération ou ajustement des poules
    BROUILLON --> ACTIF : Validation des poules (poules générées, format avec poules)
    ACTIF --> [*] : Tableau terminé (tranche ultérieure)
    BROUILLON --> [*] : Suppression
```

Règles : inscriptions, configuration, poules et suppression ne sont possibles qu'au statut `BROUILLON`. Toute modification d'inscription ou de configuration supprime les poules déjà générées.

## F. Diagramme de Séquence : Génération des Poules et Forfait

```mermaid
sequenceDiagram
    autonumber
    actor JA as Poste Juge-Arbitre (/admin)
    participant API as Routes REST (Fastify)
    participant UoW as TournamentUnitOfWork
    participant Domain as Domaine (poules, forfait)
    participant Repo as Dépôts transactionnels
    participant Bus as RealtimeEventBus

    JA->>API: POST /api/t/T1/admin/brackets/B1/pools/generate
    API->>UoW: execute(T1, generateBracketPools)
    UoW->>Repo: SELECT … FOR UPDATE sur le tournoi
    UoW->>Repo: joueurs inscrits au tableau (statut PRESENT)
    UoW->>Domain: computePoolSizes, serpentin, calendrier des matchs
    UoW->>Repo: replacePools(poules, joueurs, matchs PRET)
    API-->>JA: 200 tableau, poules, matchs

    JA->>API: POST …/pools/move { playerId, targetPoolId }
    API->>UoW: execute(T1, movePlayerBetweenBracketPools)
    UoW->>Domain: findPoolMoveRejection puis déplacement
    UoW->>Repo: replacePoolContents(2 poules, matchs recalculés)
    API-->>JA: 200 ou 409 POOL_MOVE_REJECTED

    JA->>API: PUT …/players/P1/status { FORFAIT }
    API->>UoW: execute(T1, changePlayerStatus)
    UoW->>Repo: matchs non terminés de P1 dans les tableaux ACTIF
    UoW->>Domain: planForfeitCascade (PRET, EN_COURS, A_VALIDER)
    UoW->>Repo: save(matchs TERMINE, adversaire vainqueur), release(tables occupées), journal
    API->>Bus: publish(table-changed, match-changed, room-changed)
    API-->>JA: 200 joueur, nombre de matchs attribués
```

## G. Diagramme de Séquence : Écran Live et Resynchronisation

```mermaid
sequenceDiagram
    autonumber
    actor Ecran as Écran géant (/t/T1/live)
    participant API as Routes REST & SSE (Fastify)
    participant Query as getLiveView (Application)
    participant Domain as rankPool (Domaine)
    participant Bus as RealtimeEventBus
    actor JA as Poste Juge-Arbitre

    Ecran->>API: GET /api/t/T1/live
    API->>Query: getLiveView(T1)
    Query->>Domain: rankPool par poule des tableaux ACTIF
    API-->>Ecran: generatedAt, tables, poules (classements provisoires), tableaux
    Ecran->>API: GET /api/t/T1/events/public (SSE)

    JA->>API: POST …/admin/matches/M7/assign { tableNumber: 6 }
    API->>Bus: publish(table-changed, match-changed : PUBLIC)
    Bus-->>Ecran: signal SSE
    Ecran->>API: GET /api/t/T1/live (une requête à la fois, coalescée)
    API-->>Ecran: Table 6 : Bob contre David, appel récent mis en évidence

    Note over Ecran,API: Coupure réseau : plus de signal, le silence dépasse deux battements
    Ecran->>API: reconnexion SSE
    Ecran->>API: GET /api/t/T1/live
    API-->>Ecran: état à jour des tables et des classements, sans rechargement
```

## H. Diagramme de Séquence : Phase Finale (génération, progression, classement)

```mermaid
sequenceDiagram
    autonumber
    actor JA as Poste Juge-Arbitre (/admin)
    participant API as Routes REST (Fastify)
    participant UoW as TournamentUnitOfWork
    participant Domain as Domaine (knockout)
    participant Repo as Dépôts transactionnels
    participant Bus as RealtimeEventBus

    JA->>API: GET /api/t/T1/admin/brackets/B1/final-phase
    API-->>JA: classements de poule, blocages (POOLS_NOT_FINISHED, UNRESOLVED_TIES)
    JA->>API: PUT …/pools/P1/tie-order { playerIds }
    API->>Repo: pools.tie_order
    JA->>API: POST …/final-phase
    API->>UoW: execute(T1, generateFinalPhase)
    UoW->>Domain: rankPool puis selectKnockoutQualifiers puis arrangeKnockoutEntrants
    UoW->>Domain: buildKnockoutStructure (barrages, exemptions, tableau intégral)
    UoW->>Repo: knockout_entrants, matches (MAIN, CONSOLATION)
    UoW->>Domain: synchronizeKnockoutTrees (forfaits en chaîne)
    API->>Bus: publish(bracket-changed : PUBLIC ; room-changed : ADMIN)
    API-->>JA: 200 arbres

    JA->>API: POST …/matches/M7/validate
    UoW->>Domain: resolveKnockout (vainqueur au tour suivant, perdant au match de classement)
    UoW->>Repo: save(M7 TERMINE, matchs suivants PRET)
    JA->>API: GET …/brackets/B1/ranking
    API->>Domain: computeKnockoutPlacements
    API-->>JA: sections, places uniques ou partagées
```

## I. Diagramme de Séquence : Import des Inscriptions depuis un Export de Formulaire

```mermaid
sequenceDiagram
    autonumber
    actor JA as Juge-arbitre
    participant UI as Assistant d'import (web)
    participant DOM as Domaine (fonctions pures)
    participant LS as localStorage
    participant API as API Fastify
    participant APP as Cas d'usage importPlayers

    JA->>UI: Choisit un fichier CSV ou colle un tableau
    UI->>DOM: parseDelimitedText (séparateur, guillemets, retours à la ligne)
    DOM-->>UI: Enregistrements avec numéro de ligne d'origine
    UI->>LS: Profil mémorisé pour la signature des titres ?
    alt Profil connu et tableaux résolus
        LS-->>UI: Rôles de colonnes et choix de tableaux
    else Nouveau formulaire
        UI->>DOM: suggestColumnRoles, groupBracketValues
        DOM-->>UI: Rôles proposés, graphies regroupées par tableau
        JA->>UI: Valide ou corrige colonnes et tableaux
    end
    UI->>DOM: buildFormImport (doublons ignorés, lignes vides, erreurs)
    DOM-->>UI: Aperçu et lignes prêtes
    JA->>UI: Écarte éventuellement des lignes puis importe
    UI->>API: POST /admin/players/import (rows, sans coordonnées)
    API->>APP: importPlayers(rows)
    alt Aucune erreur
        APP-->>API: Joueurs créés, inscriptions
        API-->>UI: 200
        UI->>LS: Mémorise la correspondance
    else Erreurs de ligne
        APP-->>API: PlayerImportRejectedError (numéros de ligne du fichier)
        API-->>UI: 422 (erreurs, hasOnlyForceableErrors)
        UI-->>JA: Erreurs listées, forçage proposé si seule la politique est en cause
    end
```
