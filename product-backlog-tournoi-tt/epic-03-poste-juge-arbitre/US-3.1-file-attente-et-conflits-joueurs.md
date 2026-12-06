# US 3.1 — File d'attente intelligente et détection de conflits joueurs

## Description
**En tant que** Juge-Arbitre,  
**Je veux** visualiser la file de tous les matchs prêts à être lancés tous tableaux confondus, avec une détection automatique des joueurs déjà occupés,  
**Afin d'éviter** d'appeler un joueur déjà en match sur une autre table.

---

## Règles de gestion
* La file d'attente regroupe tous les matchs au statut `PRET` (les deux joueurs sont identifiés) de tous les tableaux actifs du tournoi.
* Un joueur est considéré comme **occupé** s'il participe actuellement à un match au statut `EN_COURS` ou `A_VALIDER` (dans n'importe quel tableau).
* Tout match en attente impliquant un joueur occupé affiche un indicateur visuel clair : **`Occupé (Table X)`** et est verrouillé contre le lancement automatique.
* Pour faciliter la rotation, chaque match affiche l'heure de fin du dernier match joué par chacun des deux joueurs (temps de repos).
* Possibilité de filtrer la file par tableau ou d'activer un tri intelligent (priorité aux tableaux en retard ou aux joueurs ayant le plus long temps d'attente).

## Précisions de réalisation
* La file est calculée à la lecture : un match dont un joueur est occupé reste visible mais son bouton « Affecter » est verrouillé et le badge `Occupé (Table X)` est affiché.
* Tri : ordre du tableau (par défaut) ou plus long repos ; filtre par tableau. Un joueur sans match terminé n'a pas d'heure de fin ; un match gagné ou perdu par forfait ne compte pas comme match joué.
* L'affectation est aussi refusée côté serveur (`PLAYER_BUSY`, 409) avec la liste des joueurs occupés.

---

## Critères d'acceptation (Gherkin)

```gherkin
Fonctionnalité : Détection des conflits joueurs en multi-tableaux

  Scénario : Blocage d'un match dont un joueur est déjà sur une table
    Étant donné que "Lucas Martin" joue actuellement un match sur la "Table 3" dans le "Tableau A"
    Et qu'il a un match au statut "PRET" dans le "Tableau B" contre "Paul Bernard"
    Quand je consulte la file d'attente des matchs sur le poste Juge-Arbitre
    Alors le match "Lucas Martin vs Paul Bernard" affiche le badge "Lucas Martin occupé (Table 3)"
    Et le système empêche son affectation automatique à une table libre
```
