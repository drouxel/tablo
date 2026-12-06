# US 2.2 — Génération et ajustement manuel des poules

## Description
**En tant que** Juge-Arbitre,  
**Je veux** générer automatiquement des poules équilibrées tout en gardant la main pour déplacer un joueur avant le lancement,  
**Afin de** garantir l'équité sportive et éviter les rencontres entre proches dès le premier tour.

---

## Règles de gestion
* **Calcul du nombre de poules :** Pour $M$ joueurs inscrits et une taille cible de $K \in \{3, 4\}$, le nombre de poules est $\lfloor M / K \rfloor$ ou $\lceil M / K \rceil$ afin d'éviter toute poule de 2 joueurs (ex. 10 joueurs avec cible 3 $\rightarrow$ 2 poules de 3 et 1 poule de 4). Les poules les plus grandes portent les premiers noms (Poule A). Aucune répartition en poules de 3 ou 4 n'existe pour moins de 3 joueurs ni pour 5 joueurs : le système l'indique au JA.
* **Répartition en serpentin :** Les joueurs sont triés par `rating` décroissant puis distribués en serpentin (ex. 3 poules : P1=[1,6,7], P2=[2,5,8], P3=[3,4,9]). Si aucun rating n'est renseigné, l'ordre est aléatoire.
* **Ajustement manuel :** Tant que le tableau est en statut `BROUILLON`, le JA peut glisser-déposer un joueur d'une poule à une autre, à condition que la poule d'origine garde au moins 2 joueurs.
* **Ordre des matchs dans la poule :**
  * Poule de 3 : `1-3`, `2-3`, `1-2`.
  * Poule de 4 : `1-4`, `2-3`, `1-3`, `2-4`, `1-2`, `3-4`.

---

## Critères d'acceptation (Gherkin)

```gherkin
Fonctionnalité : Génération et ajustement manuel des poules

  Scénario : Répartition en serpentin de 10 joueurs en poules de 3/4
    Étant donné un tableau avec 10 joueurs classés de 1 à 10 et une taille de poule cible de 3
    Quand je clique sur "Générer les poules"
    Alors le système crée 3 poules (2 poules de 3 joueurs et 1 poule de 4 joueurs)
    Et les têtes de série n°1, n°2 et n°3 sont placées respectivement en Poule A, Poule B et Poule C

  Scénario : Déplacement manuel d'un joueur avant validation des poules
    Étant donné que les poules sont générées en mode "BROUILLON"
    Quand je déplace un joueur de la Poule A vers la Poule B
    Alors les listes des joueurs et la liste des matchs générés pour les Poules A et B sont recalculées immédiatement
```
