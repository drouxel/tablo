# Tablo

Gestionnaire de tournois de tennis de table pour les associations : inscriptions, poules, tableaux à élimination, appel des matchs aux tables, saisie des scores sur téléphone, écran public en direct, classement final et exports.

Tablo se déploie **dans un gymnase, sur un seul PC** (sans internet), ou sur un serveur. Le juge-arbitre pilote le tournoi depuis un navigateur, les joueurs saisissent leurs scores en scannant le QR code de leur table, le public suit les matchs sur un écran.

## Démarrage rapide (Docker)

Prérequis : [Docker](https://docs.docker.com/get-docker/) avec Compose.

```bash
cp .env.example .env
docker compose up --build
```

Ouvrir <http://localhost:3000>, puis créer un tournoi. Les données sont conservées dans le volume Docker `database-data`.

Autres façons de lancer le projet (développement, sans Docker, sur le réseau local du gymnase) : [docs/lancer-en-local.md](docs/lancer-en-local.md).

## Pile technique

| Couche   | Choix                                                                |
| :------- | :------------------------------------------------------------------- |
| Langage  | TypeScript (monorepo pnpm)                                           |
| API      | Fastify 5, Kysely, PostgreSQL 17, authentification JWT (jose)        |
| Web      | Angular 22 (signals, composants autonomes), thèmes clair et sombre   |
| Temps réel | Server-Sent Events                                                 |
| Qualité  | Prettier, ESLint (frontières d'architecture), Vitest, Husky          |

## Organisation du dépôt

```text
packages/
  domain/        règles métier pures (poules, tableaux, matchs, classements, import), sans dépendance
  application/   cas d'usage et ports (dépend du domaine)
  contracts/     schémas des échanges API partagés entre l'API et le web
apps/
  api/           serveur Fastify, adaptateurs PostgreSQL, migrations
  web/           application Angular
architecture-technique-tournoi-tt/   architecture, conventions, ADR, diagrammes, direction artistique
product-backlog-tournoi-tt/          backlog produit (epics et user stories)
recette/                             cahier de tests manuels et jeux de données CSV
docs/                                guides d'exploitation
```

L'architecture est hexagonale : `domain` ← `application` ← `api`, avec des règles ESLint qui interdisent les dépendances à rebours.

## Commandes courantes

Prérequis : Node.js ≥ 24.15 (voir `.nvmrc`) et pnpm 12.26 (`corepack enable`).

| Commande                  | Effet                                                              |
| :------------------------ | :----------------------------------------------------------------- |
| `pnpm install`            | installe les dépendances                                           |
| `pnpm dev:api`            | API en mode watch sur le port 3000                                 |
| `pnpm dev:web`            | web sur <http://localhost:4200>, proxy `/api` vers le port 3000    |
| `pnpm check`              | format, lint, typecheck et tests avec couverture                   |
| `pnpm test`               | tests de tous les paquets (pas de Docker requis)                   |
| `pnpm build`              | compile l'API et le web                                            |

## Documentation

- [Lancer le projet en local](docs/lancer-en-local.md)
- [Architecture technique, conventions, ADR](architecture-technique-tournoi-tt/README.md)
- [Product backlog](product-backlog-tournoi-tt/)
- [Cahier de tests manuels](recette/cahier-de-tests-manuels.md)
