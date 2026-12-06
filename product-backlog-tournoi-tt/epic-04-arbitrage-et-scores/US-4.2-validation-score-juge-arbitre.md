# US 4.2 — Validation, correction ou rejet par le Juge-Arbitre

## Description
**En tant que** Juge-Arbitre,  
**Je veux** contrôler en un coup d'œil les scores remontés par QR code (ou saisir les feuilles papier) et les valider en un clic,  
**Afin de** garantir l'exactitude des résultats avant de libérer la table et faire avancer la compétition.

---

## Règles de gestion
* Les matchs au statut `A_VALIDER` apparaissent en priorité dans une zone d'alerte dédiée sur le poste du JA (avec signal visuel et option sonore).
* Pour chaque match `A_VALIDER`, le JA voit : la table, le tableau, les joueurs, le détail des sets et le vainqueur calculé.
* Actions disponibles pour le JA :
  1. **Valider (1 clic) :** Le match passe à `TERMINE`, la table repasse `LIBRE`, le classement de poule est mis à jour ou les joueurs sont propulsés vers `next_match_win_id` et `next_match_lose_id` (qui passent alors à `PRET` si leurs deux adversaires sont connus).
  2. **Corriger & Valider :** Ouvre le formulaire pré-rempli permettant au JA de rectifier un score (ex. inversion des joueurs) et de valider directement.
  3. **Rejeter :** Annule le score soumis et repasse le match au statut `EN_COURS` (l'écran mobile `/t/{tournamentId}/table/{tableNumber}` réaffiche le formulaire de saisie).
* Pour les matchs `EN_COURS` arbitrés sur papier, le JA clique sur la table pour ouvrir la modale de saisie et valider directement.
* **Correction d'un match `TERMINE` :** le JA peut corriger le score d'un match déjà validé.
  * Si un match aval est `EN_COURS` ou `A_VALIDER`, la correction est refusée et les matchs bloquants sont listés.
  * Si des matchs aval sont `TERMINE`, le système affiche les résultats qui seront invalidés et demande une confirmation explicite avant d'appliquer la correction.
  * Après correction, classements de poule et routage des joueurs sont recalculés à partir des résultats.

## Précisions de réalisation
* Seul le juge-arbitre valide ; « Corriger & valider » et la saisie directe depuis `EN_COURS` passent par `POST …/validate` avec les manches.
* La correction d'un match de poule recalcule le vainqueur et le classement ; elle est refusée une fois la phase finale générée (annuler d'abord le tableau final).
* Dans un arbre, une correction qui ne change pas le vainqueur n'a aucun effet aval. Si le vainqueur change : refus (409) avec la liste des matchs aval en cours ou à valider ; sinon confirmation explicite avec la liste des résultats aval effacés en cascade.
* Un match perdu par forfait (WO) n'est pas corrigeable.

---

## Critères d'acceptation (Gherkin)

```gherkin
Fonctionnalité : Validation des scores par le Juge-Arbitre

  Scénario : Validation en un clic d'un score remonté par QR code
    Étant donné un match sur la "Table 2" au statut "A_VALIDER" avec le score "3-1" pour "Alice"
    Quand je clique sur "Valider" sur le poste Juge-Arbitre
    Alors le match passe au statut "TERMINE"
    Et la "Table 2" redevient "LIBRE"
    Et "Alice" est automatiquement placée dans le match suivant de l'arbre

  Scénario : Rejet d'un score erroné
    Étant donné un match sur la "Table 2" au statut "A_VALIDER"
    Quand je clique sur "Rejeter"
    Alors le score soumis est supprimé
    Et le match repasse au statut "EN_COURS" sur la "Table 2"

  Scénario : Correction d'un match terminé dont le match suivant est déjà joué
    Étant donné un quart de finale "TERMINE" gagné par "Alice" et une demi-finale "TERMINE" jouée par "Alice"
    Quand je corrige le quart de finale pour que "Bob" soit déclaré vainqueur
    Alors le système liste la demi-finale qui sera invalidée et demande une confirmation
    Et après confirmation "Bob" est placé en demi-finale, qui repasse au statut "PRET" ou "EN_ATTENTE"

  Scénario : Correction refusée lorsqu'un match aval est en cours
    Étant donné un quart de finale "TERMINE" dont la demi-finale suivante est "EN_COURS"
    Quand je tente de corriger le quart de finale
    Alors la correction est refusée et la demi-finale en cours est indiquée comme bloquante
```
