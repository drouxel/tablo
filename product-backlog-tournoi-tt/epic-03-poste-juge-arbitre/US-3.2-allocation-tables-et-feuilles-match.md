# US 3.2 — Affectation des matchs aux tables et feuilles de match

## Description
**En tant que** Juge-Arbitre,  
**Je veux** lancer un match sur une table libre (en un clic ou par glisser-déposer) et imprimer sa feuille de match si le mode papier/hybride est actif,  
**Afin de** fluidifier l'occupation des aires de jeu.

---

## Règles de gestion
* L'affectation d'un match `PRET` à une table `LIBRE` effectue les actions suivantes :
  1. Le match passe au statut `EN_COURS` avec `table_number = X`.
  2. La table `X` passe au statut `OCCUPÉE`.
  3. L'écran `/t/{tournamentId}/live` est notifié en temps réel pour afficher l'appel du match sur la Table `X`.
  4. Si `score_entry_mode` est `QR_CODE` ou `HYBRID`, la page `/t/{tournamentId}/table/X` charge immédiatement ce match.
  5. Si `score_entry_mode` est `PAPER_SHEET` ou `HYBRID`, un bouton d'impression permet d'éditer la feuille de match (nom du tableau, numéro de table, noms des joueurs, grille des sets vierges, et QR code individuel du match en mode hybride).
* Le JA peut à tout moment annuler le lancement d'un match (`EN_COURS` $\rightarrow$ `PRET`) ou le déplacer vers une autre table libre en cas d'incident matériel.
* Deux affectations simultanées sur la même table ou pour le même joueur ne peuvent pas réussir toutes les deux : la seconde est refusée avec un message explicite.

## Précisions de réalisation
* Ordre des contrôles serveur : match `PRET`, table existante et libre (`TABLE_NOT_FREE`), joueurs non occupés (`PLAYER_BUSY`). L'occupation est portée en base par `tournament_tables.match_id` (unique), donc deux affectations concurrentes ne peuvent pas réussir.
* Feuilles de match : page imprimable `/t/{tournamentId}/admin/feuilles-de-match` (une feuille par match sélectionné) ; le QR code individuel de la feuille `HYBRID` ouvre `/t/{tournamentId}/match/{matchId}`.
* L'écran `/live` est livré avec la tranche suivante ; l'événement d'appel est déjà publié sur le flux public.

---

## Critères d'acceptation (Gherkin)

```gherkin
Fonctionnalité : Affectation d'un match à une table

  Scénario : Lancement d'un match sur la Table 5 en mode Hybride
    Étant donné un tournoi configuré en mode "HYBRID"
    Et la "Table 5" au statut "LIBRE"
    Quand j'affecte le match "Alice vs Chloé" à la "Table 5"
    Alors le statut de la "Table 5" devient "OCCUPÉE"
    Et le match passe au statut "EN_COURS"
    Et la page mobile "/t/{tournamentId}/table/5" affiche le formulaire de score pour "Alice vs Chloé"
    Et le bouton "Imprimer la feuille de match" est disponible sur la carte de la Table 5
```
