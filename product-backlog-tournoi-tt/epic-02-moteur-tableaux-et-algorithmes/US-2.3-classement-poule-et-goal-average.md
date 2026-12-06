# US 2.3 — Calcul du classement de poule et départage au Goal-Average

## Description
**En tant que** système,  
**Je veux** recalculer en temps réel le classement d'une poule dès qu'un match est validé en appliquant strictement les règles de départage au goal-average,  
**Afin de** déterminer les rangs exacts de chaque joueur dans la poule.

---

## Règles de gestion
* Attribution des points : Victoire = `2 pts`, Défaite = `1 pt`, Forfait / Disqualification = `0 pt`.
* Algorithme de tri en cas d'égalité de points entre $k$ joueurs :
  * Si $k = 2$ : Le vainqueur de la confrontation directe passe devant.
  * Si $k \ge 3$ (**Goal-average particulier** — calculé uniquement sur les matchs disputés entre les $k$ joueurs concernés) :
    1. Nombre de points classement dans ce sous-groupe.
    2. Quotient des sets : $\frac{\text{Sets gagnés}}{\text{Sets perdus}}$ (si $\text{Sets perdus} = 0$, quotient = $+\infty$).
    3. Quotient des points : $\frac{\text{Points marqués}}{\text{Points encaissés}}$.
  * Si le goal-average particulier réduit le groupe sans le départager entièrement (ex. 4 joueurs à égalité dont 2 sont séparés des 2 autres) : la procédure de départage est relancée sur chaque sous-groupe restant, plus petit que le groupe d'origine (confrontation directe si 2 joueurs, goal-average particulier réduit si 3).
  * Si le goal-average particulier ne réduit pas le groupe (**Goal-average général** sur tous les matchs de la poule) :
    4. Quotient des sets sur toute la poule.
    5. Quotient des points sur toute la poule.
  * Si l'égalité reste mathématiquement parfaite : Le système signale une égalité au JA qui tranche manuellement l'ordre.
* Les quotients sont comparés par produit en croix sur des entiers, sans division ni flottant.
* Un match perdu par forfait ne compte aucune manche ni aucun point dans les quotients ; l'adversaire reçoit la victoire (2 points).
* Le classement est toujours recalculé à partir des résultats de matchs ; il n'est jamais stocké comme donnée source, ce qui permet la correction d'un résultat déjà validé.

---

## Critères d'acceptation (Gherkin)

```gherkin
Fonctionnalité : Départage au Goal-Average en poule

  Scénario : Égalité à 2 joueurs départagée par confrontation directe
    Étant donné une poule de 4 joueurs où Alice et Bob ont tous deux 5 points
    Et qu'Alice a battu Bob lors de leur match de poule
    Quand le classement de la poule est calculé
    Alors Alice est classée devant Bob indépendamment de leurs scores contre les autres joueurs

  Scénario : Égalité à 3 joueurs départagée par goal-average particulier
    Étant donné une poule où Alice, Bob et Chloé ont chacun 5 points (1 victoire et 1 défaite entre eux)
    Et que sur leurs confrontations directes Alice a un ratio de sets de 4/3, Bob 3/3 et Chloé 3/4
    Quand le classement de la poule est calculé
    Alors l'ordre du classement est : 1. Alice, 2. Bob, 3. Chloé

  Scénario : Forfait en poule
    Étant donné une poule de 3 joueurs où Chloé déclare forfait contre Alice
    Quand le classement de la poule est calculé
    Alors Alice reçoit 2 points et Chloé 0 point pour ce match
    Et aucune manche ni aucun point de ce match n'entre dans les quotients

  Scénario : Égalité à 4 joueurs partiellement départagée par le goal-average particulier
    Étant donné une poule où 4 joueurs sont à égalité de points
    Et que le goal-average particulier sépare Alice et Bob de Chloé et David, sans départager Chloé et David entre eux
    Quand le classement de la poule est calculé
    Alors Alice et Bob sont classés devant Chloé et David
    Et Chloé et David sont départagés par leur confrontation directe
```
