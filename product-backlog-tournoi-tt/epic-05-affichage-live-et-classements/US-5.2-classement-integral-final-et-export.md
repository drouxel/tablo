# US 5.2 — Consultation et export du classement intégral final

## Description
**En tant que** Juge-Arbitre,  
**Je veux** consulter et exporter le classement intégral complet de chaque tableau dès la fin des matchs,  
**Afin d'annoncer** le palmarès complet de la 1ère à la dernière place lors de la remise des récompenses.

---

## Règles de gestion
* Dès que tous les matchs d'un tableau sont au statut `TERMINE`, l'onglet *"Classement Final"* affiche le classement complet :
  * **Si Tableau Intégral activé :** Chaque joueur possède un rang unique de `1` à `N` déterminé par l'issue des finales et matchs de classement (y compris les places `(P+1)` à `N` issues des matchs de classement des perdants de barrages).
  * **Si Élimination simple :** Classement par tour atteint (`1er`, `2e`, `3e ex-aequo` ou `3e/4e` si petite finale, `5e-8e`, etc.).
* Boutons d'export disponibles par tableau et pour l'ensemble du tournoi :
  * **Export CSV** (pour archivage ou calcul de points internes du club).
  * **Export PDF** : fichier téléchargeable, mis en page pour être affiché ou imprimé lors de la remise des prix.
* Les deux exports sont générés dans le navigateur à partir du classement affiché ; ils fonctionnent sans accès Internet.
* Si un résultat est corrigé après la fin du tableau, le classement affiché et les exports reflètent immédiatement la correction.

## Précisions de réalisation
* Le classement est calculé à chaque lecture (`GET /admin/brackets/{id}/ranking`, `GET /admin/rankings`) : une correction se reflète aussitôt. Sections : Tableau principal, Consolante, Non qualifiés (places partagées après les arbres) ou Poule.
* Sans tableau intégral, les perdants d'un tour partagent un intervalle de places (« 3e–4e ») ; en tableau intégral chaque place est unique. Le classement est provisoire tant que des matchs restent à jouer.
* CSV (UTF-8 avec BOM, séparateur `;`) et PDF sont générés dans le navigateur, sans réseau ni dépendance, par tableau et pour tout le tournoi (page Classements).

---

## Critères d'acceptation (Gherkin)

```gherkin
Fonctionnalité : Classement intégral final et export

  Scénario : Affichage du classement complet sans ex-aequo en Tableau Intégral
    Étant donné un tableau de 11 joueurs configuré en "Tableau Intégral" dont tous les matchs sont terminés
    Quand je consulte l'onglet "Classement Final"
    Alors le système affiche la liste ordonnée des 11 joueurs de la place 1 à la place 11 sans aucun ex-aequo
    Et je peux télécharger ce classement au format CSV et PDF

  Scénario : Export hors connexion Internet
    Étant donné un poste du Juge-Arbitre sans accès Internet et un tableau terminé
    Quand je clique sur "Exporter en PDF"
    Alors un fichier PDF contenant le classement complet est téléchargé
```
