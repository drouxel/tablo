# 1. Architecture Système & Scalabilité (Local-First vers Cloud)

Les décisions détaillées et leurs alternatives sont consignées dans `07-decisions-architecturales.md`.

## Vue d'ensemble : Architecture Hexagonale (Ports & Adapters)

Afin de garantir une exécution autonome sur un réseau local de gymnase (sans accès Internet) tout en restant déployable en Cloud, l'application repose sur une **Architecture Hexagonale** packagée sous forme de conteneurs OCI (`Docker` / `Docker Compose`).

```text
+-------------------------------------------------------------------+
|                     FRONTEND (Angular, PWA légère)                |
| /t/:id/admin | /t/:id/table/:n (mobile, bundle minimal) | /t/:id/live |
+---------------------------------+---------------------------------+
                                  | HTTP/REST + SSE
+---------------------------------v---------------------------------+
|                      COUCHE ADAPTATEURS ENTRANTS (Fastify)        |
|   Routes REST (validation zod) | Flux SSE | Session PIN du JA     |
+---------------------------------+---------------------------------+
                                  |
+---------------------------------v---------------------------------+
|                   APPLICATION (cas d'usage + ports)               |
+---------------------------------+---------------------------------+
                                  |
+---------------------------------v---------------------------------+
|                      DOMAINE MÉTIER (Cœur Pur)                    |
|  Moteur Poules/Goal-Average | Générateur Arbres/Barrages | Arbitre |
|           (Zéro dépendance framework ou base de données)          |
+---------------------------------+---------------------------------+
                                  | Interfaces (Ports Sortants)
+---------------------------------v---------------------------------+
|                      COUCHE ADAPTATEURS SORTANTS                  |
|        Repositories Kysely        |   Bus d'Événements (mémoire)   |
+-----------------+--------------------------------+----------------+
                  |                                |
        +---------v---------+            +---------v---------+
        |    PostgreSQL     |            | LISTEN/NOTIFY     |
        | (local et Cloud)  |            | (multi-instances) |
        +-------------------+            +-------------------+
```

## Stack Technique Retenue

* **Langage & monorepo :** **TypeScript `strict`** (6.0.x, version exigée par Angular 22) et **Node.js ≥ 24.15** partout, `pnpm workspaces` (`domain`, `application`, `contracts`, `api`, `web`). Les règles sportives (validation des sets) sont écrites une seule fois et exécutées côté client et serveur.
* **Backend :** **Fastify** avec une **composition root manuelle** (`apps/api/src/composition-root.ts`) qui instancie les adaptateurs et les cas d'usage. Aucun conteneur d'injection, aucun décorateur : les dépendances sont passées par constructeur.
* **Persistance :** **PostgreSQL** en local et en Cloud, accès par **Kysely** et son `Migrator`. Sauvegarde par `pg_dump`.
* **Temps réel :** **SSE** par tournoi, avec `Last-Event-ID` et resynchronisation par snapshot REST à la reconnexion. Bus d'événements en mémoire derrière un port ; PostgreSQL `LISTEN/NOTIFY` pour le multi-instances.
* **Concurrence :** la frontière de cohérence est le tournoi ; chaque commande verrouille sa ligne (`SELECT … FOR UPDATE`).
* **Multi-tournois :** `tournamentId` sur toutes les entités et dans les URLs. `PUBLIC_BASE_URL` sert de base aux QR codes de tables (`/t/{tournamentId}/table/{tableNumber}`).
* **Authentification :** PIN du juge-arbitre haché (`argon2id`), échangé contre un **JWT** (`Authorization: Bearer`) lié au tournoi ; flux SSE d'administration lu par `fetch` en streaming.
* **Identifiants :** `tournamentId` en **UUID v7** ; création de tournoi libre, protégeable par `INSTANCE_CREATION_KEY`.
* **Impression et export :** `@media print` pour QR codes et feuilles de match ; PDF du classement généré dans le navigateur (`pdfmake`, chargé en différé) ; CSV généré dans le navigateur.
* **Frontend :** **Angular** (signals, composants standalone, `zoneless`, `@angular/cdk`), route `/table` chargée en différé avec budget de bundle contrôlé en CI.
