# US 2.1 — Paramétrage sportif d'un tableau

## Description
**En tant que** Juge-Arbitre,  
**Je veux** configurer chaque tableau indépendamment (format sportif, nombre de sets, points par set, consolante, tableau intégral),  
**Afin d'adapter** la formule de compétition au niveau des participants et au temps disponible.

---

## Règles de gestion
* Paramètres obligatoires d'un tableau :
  * `name` : Nom du tableau (ex. "Tableau Principal", "Jeunes").
  * `format` : `POULES_PUIS_TABLEAU`, `TABLEAU_DIRECT`, ou `POULE_UNIQUE`.
  * `sets_to_win` : Nombre de sets gagnants pour remporter un match (défaut = `3`, choix : `1`, `2`, `3`, `4`).
  * `points_per_set` : Nombre de points pour remporter un set (défaut = `11`, choix : `11`, `15`, `21`).
* Paramètres spécifiques si `format == POULES_PUIS_TABLEAU` :
  * `pool_size` : Taille cible des poules (`3` ou `4` joueurs).
  * `qualifiers_per_pool` : Nombre de qualifiés par poule pour le tableau principal (ex. `2`).
  * `has_consolation` : Booléen (si `true`, les joueurs non qualifiés pour le principal basculent dans un tableau consolante).
  * `main_full_ranking` : Booléen (active le tableau intégral sur le tableau principal).
  * `consolation_full_ranking` : Booléen (active le tableau intégral sur la consolante ; exige la consolante).
* `qualifiers_per_pool` est compris entre `1` et `pool_size - 1`. Le nom d'un tableau est unique dans le tournoi (sans tenir compte de la casse ni des accents).
* Si la politique multi-tableaux du tournoi est `EXCLUSIVE_GROUPS`, un tableau peut porter un `exclusive_group` : deux tableaux du même groupe sont incompatibles pour un même joueur.
* Un tableau est `BROUILLON` tant que ses poules ne sont pas validées ; il n'est modifiable et supprimable que dans cet état. Modifier sa configuration supprime les poules déjà générées.

## Précisions de réalisation
* Lancer un tableau `TABLEAU_DIRECT` génère immédiatement son arbre à partir des joueurs présents inscrits (au moins 2), placés par niveau ; ce format n'a ni consolante ni tableau intégral. Lancer un tableau à poules valide les poules ; l'arbre se génère ensuite à la demande (US 2.4).

---

## Critères d'acceptation (Gherkin)

```gherkin
Fonctionnalité : Paramétrage sportif d'un tableau

  Scénario : Création d'un tableau avec valeurs par défaut et options intégrales
    Étant donné un tournoi existant
    Quand je crée un tableau nommé "Toutes Catégories" au format "POULES_PUIS_TABLEAU"
    Alors les règles de score par défaut sont initialisées à 3 sets gagnants et 11 points par set
    Et je peux activer la consolante, cocher "Tableau Intégral" pour le principal et la consolante
    Et enregistrer la configuration du tableau
```
