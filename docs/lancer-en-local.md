# Lancer Tablo en local

Trois façons de lancer le projet, de la plus simple à la plus légère. Dans tous les cas, l'application est une seule URL : l'API Fastify sert aussi le site web compilé (sauf en mode développement, où le site tourne sur le port 4200).

| Mode                                     | Pour quoi faire                         | Docker | PostgreSQL            |
| :--------------------------------------- | :-------------------------------------- | :----: | :-------------------- |
| [A. Tout en Docker](#a-tout-en-docker)   | utiliser Tablo, tenir un tournoi        | oui    | conteneur            |
| [B. Développement](#b-développement)     | modifier le code (rechargement à chaud) | oui    | conteneur            |
| [C. Sans Docker](#c-sans-docker-pglite)  | essayer ou développer sans Docker       | non    | PGlite (embarqué)    |

## Prérequis

- **Git**.
- **Docker** avec Compose (modes A et B).
- **Node.js ≥ 24.15** (modes B et C) : le fichier `.nvmrc` indique la version 24. Angular 22 refuse les versions plus anciennes.
- **pnpm 12.26** (modes B et C) : `corepack enable` active la version fixée par le dépôt (`packageManager`).

```bash
git clone git@github.com:drouxel/tablo.git
cd tablo
```

## A. Tout en Docker

```bash
cp .env.example .env      # Windows PowerShell : Copy-Item .env.example .env
docker compose up --build
```

Ouvrir <http://localhost:3000>. Au premier démarrage, l'API applique les migrations de la base.

| Action                              | Commande                                    |
| :---------------------------------- | :------------------------------------------ |
| Arrêter (données conservées)        | `docker compose down`                       |
| Redémarrer en arrière-plan          | `docker compose up -d`                      |
| Voir les journaux de l'API          | `docker compose logs -f api`                |
| **Effacer toutes les données**      | `docker compose down -v`                    |
| Reconstruire après une mise à jour  | `docker compose up --build`                 |

## B. Développement

PostgreSQL tourne dans Docker ; l'API et le site tournent sur votre machine avec rechargement automatique.

```bash
cp .env.example .env
pnpm install
docker compose up -d database     # PostgreSQL sur 127.0.0.1:5432
pnpm dev:api                      # API sur http://localhost:3000
pnpm dev:web                      # site sur http://localhost:4200 (dans un second terminal)
```

Ouvrir <http://localhost:4200> : le serveur de développement renvoie `/api` vers le port 3000 (`apps/web/proxy.conf.json`). L'API lit le fichier `.env` à la racine ; `DATABASE_URL` du `.env.example` pointe déjà sur le conteneur.

Les paquets `domain`, `application` et `contracts` sont consommés directement depuis leurs sources TypeScript : il n'y a rien à compiler avant de lancer.

### Contrôles avant de commiter

```bash
pnpm check        # format, lint, typecheck, tests avec couverture
pnpm build        # compile l'API (apps/api/dist) et le web (apps/web/dist)
```

Les tests de l'API utilisent PGlite en mémoire : ils ne nécessitent ni Docker ni base lancée. Un hook Husky lance lint-staged à chaque commit (Git ≥ 2.32 requis).

## C. Sans Docker (PGlite)

[PGlite](https://pglite.dev) est un PostgreSQL embarqué dans Node.js. Il convient pour essayer Tablo ou tenir un petit tournoi sur un PC où Docker n'est pas installable. Il n'accepte **qu'une seule connexion** : le pool de l'API doit donc être limité à 1. Le mode A reste préférable pour un vrai tournoi.

1. Compiler l'API et le site, depuis la racine du dépôt :

   ```bash
   pnpm install
   pnpm build
   ```

2. Créer, **en dehors du dépôt**, un dossier `tablo-local` avec ces trois fichiers.

   `package.json` :

   ```json
   {
     "name": "tablo-local",
     "private": true,
     "type": "commonjs",
     "dependencies": {
       "@electric-sql/pglite": "^0.6.1",
       "@electric-sql/pglite-socket": "^0.3.1"
     }
   }
   ```

   `db.mjs` (base embarquée, données dans `./data`) :

   ```js
   import { PGlite } from '@electric-sql/pglite';
   import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

   const db = await PGlite.create('./data');
   const server = new PGLiteSocketServer({ db, port: 54329, host: '127.0.0.1' });
   await server.start();
   console.log('PGlite prêt sur 127.0.0.1:54329');
   ```

   `pool1.cjs` (limite le pool de connexions de l'API à 1) :

   ```js
   const { createRequire } = require('node:module');
   const path = require('node:path');
   const pg = createRequire(path.join(process.cwd(), 'package.json'))('pg');
   const Original = pg.Pool;
   pg.Pool = class extends Original {
     constructor(options) {
       super({ ...options, max: 1 });
     }
   };
   ```

3. Installer et lancer la base (premier terminal) :

   ```bash
   cd tablo-local
   npm install
   node db.mjs
   ```

4. Lancer l'API (second terminal), en adaptant les chemins. Sous PowerShell :

   ```powershell
   $env:DATABASE_URL = 'postgres://postgres:postgres@127.0.0.1:54329/postgres'
   $env:PORT = '3111'
   $env:WEB_DIST_DIRECTORY = '..\web\dist\browser'
   $env:NODE_OPTIONS = '--require C:\chemin\vers\tablo-local\pool1.cjs'
   cd C:\chemin\vers\tablo\apps\api
   node dist/main.js
   ```

   Sous bash : mêmes variables avec `export`.

5. Ouvrir <http://localhost:3111>.

Pour **réinitialiser les données**, arrêter la base puis supprimer le dossier `tablo-local/data`.

## Utiliser Tablo à plusieurs appareils (gymnase)

Les téléphones des joueurs et l'écran public se connectent au PC qui héberge Tablo, sur le même réseau Wi-Fi.

1. Trouver l'adresse IP du PC (`ipconfig` sous Windows, `ip a` sous Linux), par exemple `192.168.1.50`.
2. Renseigner `PUBLIC_BASE_URL=http://192.168.1.50:3000` dans `.env` (puis `docker compose up -d`). Les QR codes des tables pointent alors vers cette adresse. Laissé vide, ils utilisent l'adresse du navigateur du juge-arbitre : ouvrez Tablo par l'adresse IP, pas par `localhost`.
3. Autoriser Node.js (ou le port 3000) dans le pare-feu du système.
4. Les téléphones ouvrent `http://192.168.1.50:3000` ; l'écran public ouvre la page « Live » du tournoi.

## Variables d'environnement

Fichier `.env` à la racine (modèle : `.env.example`).

| Variable                | Défaut | Rôle                                                                                       |
| :---------------------- | :----- | :----------------------------------------------------------------------------------------- |
| `DATABASE_URL`          | —      | URL PostgreSQL, **obligatoire** pour l'API (déjà renseignée dans `.env.example`)           |
| `PORT`                  | `3000` | port HTTP de l'API et du site                                                              |
| `HOST`                  | `0.0.0.0` | interface d'écoute                                                                      |
| `POSTGRES_PASSWORD`     | `tablo`| mot de passe de la base du conteneur (mode A et B)                                         |
| `PUBLIC_BASE_URL`       | vide   | URL de base des QR codes, par exemple `http://192.168.1.50:3000`                           |
| `JWT_SECRET`            | vide   | secret de signature des sessions du juge-arbitre, 32 caractères minimum ; vide : généré et conservé en base |
| `INSTANCE_CREATION_KEY` | vide   | clé exigée pour créer un tournoi ; vide : création libre                                   |
| `WEB_DIST_DIRECTORY`    | vide   | dossier du site compilé servi par l'API (positionné dans l'image Docker)                   |

Une valeur vide équivaut à une variable absente.

## Premier tournoi

1. Ouvrir l'application, cliquer sur la création d'un tournoi : nom, date, nombre de tables, politique multi-tableaux, mode de saisie des scores et **code PIN** du juge-arbitre.
2. Créer les tableaux (page « Tableaux »), puis inscrire les joueurs à la main ou par **import** d'un fichier CSV ou d'un export Google Forms (page « Joueurs » → « Importer un CSV »).
3. Générer les poules, lancer les tableaux, appeler les matchs depuis la « Salle ».

Un jeu de fichiers CSV d'exemple et le scénario de test complet se trouvent dans `recette/` (`cahier-de-tests-manuels.md`, `jeux-de-donnees/`).

## Problèmes fréquents

| Symptôme                                                     | Cause et remède                                                                                                         |
| :----------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------- |
| `ng` refuse de démarrer, « Node.js version … not supported » | Utiliser Node.js ≥ 24.15 (`node --version`).                                                                            |
| `pnpm` : « Cannot find matching package manager »            | `corepack enable`, ou installer pnpm 12.26.                                                                             |
| L'API s'arrête avec `Invalid environment: DATABASE_URL`      | Le fichier `.env` n'existe pas : `cp .env.example .env`.                                                                |
| `ECONNREFUSED 127.0.0.1:5432`                                | La base n'est pas démarrée : `docker compose up -d database` et attendre qu'elle soit « healthy ».                      |
| Port 3000 ou 5432 déjà utilisé                               | Changer `PORT` dans `.env` (et la cible de `apps/web/proxy.conf.json` en mode B), ou arrêter l'autre service.           |
| Les téléphones n'atteignent pas l'application                | Pare-feu, ou réseau Wi-Fi « invité » qui isole les appareils entre eux.                                                 |
| Les QR codes pointent vers `localhost`                       | Renseigner `PUBLIC_BASE_URL` ou ouvrir Tablo par l'adresse IP du PC.                                                    |
| `EBUSY` pendant lint ou tests (dossier OneDrive)             | Erreur transitoire du verrouillage de fichiers : relancer. Éviter de placer le dépôt dans un dossier synchronisé.       |
| Mode C : l'API se bloque au démarrage                        | `pool1.cjs` n'est pas chargé (`NODE_OPTIONS`) : PGlite n'accepte qu'une connexion.                                      |
