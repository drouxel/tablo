# US 4.1 — Saisie des scores via le QR Code de table (Vue Mobile)

## Description
**En tant que** joueur ou arbitre au bord de la table,  
**Je veux** scanner le QR code de la table et saisir simplement le score des sets à la fin de la rencontre,  
**Afin de** remonter le résultat au Juge-Arbitre sans quitter l'aire de jeu.

---

## Règles de gestion
* L'accès à `/t/{tournamentId}/table/{tableNumber}` ne nécessite aucune authentification ni installation d'application.
* Si aucun match n'est `EN_COURS` sur la table `{tableNumber}`, un écran d'attente s'affiche avec rafraîchissement automatique dès qu'un match est affecté. La page se resynchronise après une coupure de connexion.
* Lorsqu'un match est `EN_COURS`, l'interface mobile affiche :
  * Le numéro de table (`TABLE {tableNumber}`), le nom du tableau et la phase (ex. *Poule B* ou *Quart de finale*).
  * Les noms des deux joueurs et le format du match (ex. *3 sets gagnants en 11 points*).
* **Règles de validation sportive côté client et serveur (même code partagé) :**
  * Un set n'est valide que si l'un des deux joueurs atteint au moins `points_per_set` (ex. `11`) **ET** possède au moins **2 points d'écart** (ex. `11-9` valide, `11-10` invalide, `15-13` valide).
  * La saisie des sets s'arrête dès qu'un joueur atteint `sets_to_win` (ex. `3` sets).
  * Le bouton *"Envoyer le score au Juge-Arbitre"* reste désactivé tant que tous les sets joués ne sont pas valides et qu'un vainqueur n'est pas déterminé.
* À la soumission, le match passe au statut `A_VALIDER` et l'écran mobile affiche un écran de confirmation verrouillant toute double saisie.
* Le serveur revalide toujours le score soumis ; une soumission invalide est refusée même si le client l'a laissée passer.

## Précisions de réalisation
* Le serveur revalide avec le même code que le client (`@tablo/domain`). Erreurs renvoyées en codes (`INVALID_SET:n:TWO_POINT_LEAD_REQUIRED`, `NO_SETS`, `MATCH_NOT_FINISHED`, `SETS_AFTER_MATCH_END:n`).
* En mode `PAPER_SHEET`, la soumission depuis la table est refusée (`SCORE_ENTRY_DISABLED`, 403) et la page affiche le match sans formulaire.
* La soumission est publique et limitée en débit par adresse IP.

---

## Critères d'acceptation (Gherkin)

```gherkin
Fonctionnalité : Saisie mobile du score via QR Code de table

  Scénario : Validation sportive d'un score set par set
    Étant donné un match en cours sur la "Table 2" en 3 sets gagnants et 11 points par set
    Quand je scanne le QR code de la Table 2
    Et que je saisis les sets suivants : "11-8", "9-11", "11-10"
    Alors le système m'indique une erreur sur le Set 3 ("2 points d'écart requis")
    Et le bouton d'envoi reste désactivé

  Scénario : Soumission réussie d'un score valide
    Étant donné le même match sur la "Table 2"
    Quand je saisis les sets valides : "11-8", "9-11", "12-10", "11-6"
    Et que je clique sur "Envoyer le score au Juge-Arbitre"
    Alors le match passe au statut "A_VALIDER"
    Et le tableau de bord du Juge-Arbitre reçoit une notification immédiate
    Et l'écran mobile affiche "Score transmis, en attente de validation"
```
