# 4. Qualité, Formatage, Linting & Stratégie de Tests

## Outillage & Garde-fous CI/CD

Aucune Pull Request ne peut être fusionnée sans validation automatique par la pipeline d'intégration continue sur les contrôles suivants :

* **Formatage automatique :** **Prettier** (indentation 2 espaces, guillemets simples, point-virgule obligatoire, largeur maximale de ligne à 100 caractères).
* **Analyse Statique & Linting :** **ESLint** configuré avec :
  * `@typescript-eslint/recommended-type-checked` (typage strict, interdiction de `any`).
  * `sonarjs/recommended` (blocage automatique si la complexité cyclomatique d'une fonction dépasse `10`).
  * `eslint-plugin-boundaries` (règles de dépendance entre packages : `domain` n'importe rien ; `application` importe `domain` ; `contracts` n'importe aucun autre package ; `api` et `web` importent `contracts` et `domain`, jamais l'un l'autre).
  * `angular-eslint` pour `apps/web`.
* **Budget de bundle :** `angular.json` définit un budget sur le bundle initial ; les routes `/t/:id/table/:n`, `/live` et `/admin` sont des chunks différés distincts. Les schémas partagés de `contracts` passent par `zod/mini` en imports nommés (règle ESLint sur `packages/contracts`).
* **Hooks Git locaux :** **Husky + lint-staged** exécutant le formatage, le linter et les tests unitaires impactés avant chaque `git commit`.

## Pyramide de Tests & Exigences de Couverture

| Niveau de Test | Périmètre & Outils | Couverture Minimale Exigée |
| :--- | :--- | :--- |
| **Tests Unitaires** | Cœur métier pur : calculs de goal-average (égalités à 2, 3 et 4 joueurs), répartition serpentin, routage tableau intégral avec barrages et perdants de barrages, validation sportive des sets, planification des corrections en cascade. Outil : **Vitest**. | **$\ge 95\%$** sur la couche Domaine (`100%` exigé sur les moteurs de classement et de routage). |
| **Tests d'Intégration** | Routes API (Fastify `inject`), repositories Kysely, transactions atomiques, verrou de tournoi et contraintes d'unicité. Base : **PGlite** (PostgreSQL en WASM, sans Docker) pour la majorité des tests ; **Testcontainers PostgreSQL** pour un petit nombre de tests de contrat (verrous concurrents, `LISTEN/NOTIFY`). | **$\ge 80\%$** sur les adaptateurs et repositories. |
| **Tests Front** | Composants et services Angular (saisie des sets, flux SSE avec reconnexion, validateurs). Outil : **Vitest**. | **$\ge 80\%$** sur services, stores et validateurs ; templates et composants de pure présentation exclus. |
| **Tests End-to-End (E2E)** | Parcours critiques complets exécutés via navigateur headless (**Playwright**) : création tournoi $\rightarrow$ génération poules $\rightarrow$ affectation table $\rightarrow$ soumission score mobile QR code $\rightarrow$ validation JA $\rightarrow$ vérification affichage `/live`, ainsi que la correction d'un match terminé. | **$100\%$** des parcours critiques nominaux et cas d'erreur majeurs. |
