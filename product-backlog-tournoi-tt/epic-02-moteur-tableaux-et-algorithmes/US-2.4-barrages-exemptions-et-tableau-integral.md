# US 2.4 — Génération des Barrages, Exemptions et Tableaux Intégraux

## Description
**En tant que** Juge-Arbitre,  
**Je veux** générer automatiquement les tableaux finaux (Principal et Consolante) avec gestion des barrages, exemption des premiers de poule et matchs de classement intégraux (y compris pour les perdants de barrages),  
**Afin de** lancer la phase finale sans aucun calcul manuel.

---

## Règles de gestion & Algorithme
1. **Séparation Principal / Consolante :**
   * Les joueurs qualifiés en Principal forment le groupe $G_{\text{main}}$ (taille $N_{\text{main}}$).
   * Si `has_consolation == true`, les non-qualifiés forment le groupe $G_{\text{consolation}}$ (taille $N_{\text{consolation}}$). Chaque groupe est traité selon la même logique d'arbre ci-dessous.
2. **Calcul des Barrages et Exemptions (si $N$ n'est pas une puissance de 2) :**
   * Soit $P$ la puissance de 2 immédiatement inférieure à $N$ ($P < N < 2P$).
   * Nombre de barrages : $B = N - P$ (opposant $2B$ joueurs).
   * Nombre d'exemptés : $E = P - B$.
   * **Priorité d'exemption :** Les 1ers de poule sont classés entre eux selon leur performance en poule (ratio victoires/matchs, ratio sets, ratio points). Les $E$ meilleurs 1ers sont exemptés et placés directement au tour $P$ (ex. Quarts de finale).
   * **Appariement des barrages :** Les $2B$ joueurs restants disputent les barrages en évitant que deux joueurs d'une même poule ne s'affrontent dès le barrage.
3. **Routage en Tableau Intégral (`full_ranking == true`) :**
   * **Vainqueurs des barrages ($B$ joueurs) :** Rejoignent les $E$ exemptés dans le tableau principal des places `1` à `P`.
   * **Perdants des barrages ($B$ joueurs) :** Sont automatiquement reversés dans un sous-tableau / poule de classement pour disputer les places `(P + 1)` à `N` (ex. si $N=11, P=8$, les $3$ perdants de barrages jouent pour les places `9`, `10` et `11`).
   * **À chaque tour de l'arbre principal (Quarts, Demis, etc.) :**
     * `next_match_win_id` dirige le vainqueur vers le tour suivant.
     * `next_match_lose_id` dirige le perdant vers le match de classement correspondant (ex. perdants des Quarts $\rightarrow$ demi-finales places `5-8` $\rightarrow$ finale `5-6` et finale `7-8`).
4. **Déterminisme :** la génération et le routage sont des fonctions pures des résultats connus ; recalculés après la correction d'un match déjà terminé, ils produisent le même arbre pour les mêmes résultats.

## Précisions de réalisation
* La phase finale d'un tableau `POULES_PUIS_TABLEAU` se génère à la demande (« Générer le tableau final ») quand toutes les poules sont terminées et que les égalités parfaites sont tranchées par le juge-arbitre ; elle se génère au lancement pour un tableau `TABLEAU_DIRECT` ; un tableau `POULE_UNIQUE` n'a pas de phase finale.
* Le barrage j oppose les têtes de série E + j et N − 1 − j (E exemptés en tête) ; deux joueurs d'une même poule ne se rencontrent au barrage que si aucun appariement ne l'évite.
* Avec le tableau intégral, chaque tour produit un sous-arbre de classement pour ses perdants : le nombre de matchs dépasse N − 1 (11 engagés : 17 matchs). Sans tableau intégral, les perdants d'un tour partagent un intervalle de places.
* La phase finale peut être annulée tant qu'aucun de ses matchs n'a été joué ou commencé ; une fois générée, les poules sont gelées.
* Un joueur au statut `FORFAIT` perd automatiquement tous ses matchs de l'arbre dès que son adversaire est connu.

---

## Critères d'acceptation (Gherkin)

```gherkin
Fonctionnalité : Barrages, exemptions et tableau intégral

  Scénario : Génération d'un tableau à 11 qualifiés avec tableau intégral
    Étant donné un tableau avec 11 joueurs qualifiés en phase finale (issu de 4 poules) et l'option "Tableau Intégral" activée
    Quand je génère le tableau final
    Alors la puissance de 2 inférieure retenue est P = 8 (Quarts de finale)
    Et 3 matchs de barrage sont créés (6 joueurs engagés)
    Et 5 joueurs sont exemptés de barrage (dont les 4 premiers de poule en priorité) et placés directement en Quarts de finale
    Et les 3 perdants des barrages sont automatiquement routés vers un groupe de classement pour les places 9 à 11
    Et tous les perdants des Quarts de finale et Demi-finales sont routés vers des matchs de classement jusqu'à la 8e place
```
