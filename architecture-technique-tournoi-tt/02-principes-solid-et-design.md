# 2. Application des Principes SOLID au Domaine Métier

Le cœur métier (`packages/domain`) doit être totalement découplé des frameworks techniques et respecter rigoureusement les cinq principes **SOLID** :

## 1. Single Responsibility Principle (SRP)
Chaque classe ou service ne possède qu'une seule raison de changer :
* `PoolRankingCalculator` : Calcul pur des points de poule et application des règles de départage au goal-average.
* `BracketTreeGenerator` : Construction des tableaux finaux, calcul des barrages/exemptions et câblage des matchs de classement intégraux.
* `TableAllocationService` : Vérification de la disponibilité des joueurs et des tables avant affectation d'un match.
* `MatchScoringService` : Validation sportive des sets et transition d'état lors de la soumission ou validation d'un score.
* `ResultCorrectionPlanner` : Calcul des matchs aval à invalider lorsqu'un résultat `TERMINE` est corrigé.

## 2. Open/Closed Principle (OCP)
Les algorithmes de départage et de formats de compétition doivent être extensibles sans modifier le code existant :
* **Patron Chain of Responsibility pour le départage en poule :**
  `SubGroupPointsTieBreaker` $\rightarrow$ `SubGroupSetRatioTieBreaker` $\rightarrow$ `SubGroupPointRatioTieBreaker` $\rightarrow$ `GlobalSetRatioTieBreaker` $\rightarrow$ `GlobalPointRatioTieBreaker`.
  L'ajout d'un critère supplémentaire consiste uniquement à insérer un nouveau maillon dans la chaîne. Pour un groupe de deux joueurs, le critère des points du sous-groupe est la confrontation directe.
  Le départage d'un groupe à égalité est récursif : après le goal-average particulier, toute classe d'égalité plus petite que le groupe est départagée en relançant la chaîne sur elle seule ; si aucune réduction n'a eu lieu, le goal-average général s'applique.
* **Comparaison des quotients :** un quotient est représenté par un couple d'entiers (numérateur, dénominateur) et comparé par produit en croix. Aucun flottant, aucune division : un dénominateur nul représente l'infini.

## 3. Liskov Substitution Principle (LSP)
Toute implémentation d'un format de compétition (`SinglePoolFormat`, `PoolThenBracketFormat`, `DirectKnockoutFormat`) doit respecter strictement le contrat de l'interface `CompetitionFormatStrategy` (`generateInitialMatches()`, `onMatchCompleted()`, `computeFinalStandings()`) sans lever d'exception inattendue ni altérer les postconditions.

## 4. Interface Segregation Principle (ISP)
Éviter les interfaces monolithiques (*God Repositories*). Séparer les ports selon les besoins réels des cas d'usage :
* `MatchReadPort` (requêtes de lecture pour l'écran `/live` et la file d'attente).
* `MatchWritePort` (sauvegarde transactionnelle des résultats et transitions d'état).
* `TableAvailabilityPort` (interrogation et verrouillage des tables libres).
* `TournamentUnitOfWorkPort` (exécution d'une commande dans une transaction qui verrouille le tournoi).

## 5. Dependency Inversion Principle (DIP)
Le domaine métier ne dépend jamais d'une bibliothèque externe (Kysely, Fastify). Il déclare ses propres interfaces (`MatchRepositoryPort`, `RealtimeEventBusPort`) qui sont implémentées dans `apps/api/src/infrastructure` et injectées par constructeur depuis la composition root au démarrage de l'application.
