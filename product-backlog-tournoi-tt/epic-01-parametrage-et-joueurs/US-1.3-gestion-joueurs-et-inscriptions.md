# US 1.3 — Gestion des joueurs et inscriptions multi-tableaux

## Description
**En tant que** Juge-Arbitre,  
**Je veux** ajouter des joueurs manuellement ou par import CSV et les inscrire à un ou plusieurs tableaux selon les règles du tournoi,  
**Afin de** constituer rapidement les listes d'engagés.

---

## Règles de gestion
* Un joueur est défini par : `Nom`, `Prénom`, `Niveau / Points internes` (numérique optionnel, défaut = `0`, utilisé pour le seeding des poules) et `Statut` (`PRESENT`, `ABSENT`, `FORFAIT`).
* L'import CSV accepte le format `Nom;Prenom;Niveau;Tableaux` (où `Tableaux` est une liste de noms de tableaux séparés par des virgules). L'en-tête est facultatif, `Niveau` et `Tableaux` aussi. Le fichier est lu en UTF-8 ou, à défaut, en Windows-1252.
* L'import est **tout ou rien** : si une ligne est invalide (colonnes, nom ou prénom manquant, niveau non numérique, tableau inconnu ou déjà lancé, joueur en double dans le fichier ou déjà présent dans le tournoi, politique multi-tableaux dépassée), aucun joueur n'est créé et les erreurs sont listées par numéro de ligne. Si seules des violations de la politique multi-tableaux sont en cause, le JA peut importer en les forçant.
* Lors de l'inscription d'un joueur à un tableau, le système vérifie la politique `multi_bracket_policy` du tournoi :
  * En cas de dépassement du maximum ou d'incompatibilité, un message d'alerte s'affiche. Le JA peut toutefois cliquer sur *"Forcer l'inscription"* pour passer outre.
* Les inscriptions ne peuvent changer que tant que le tableau est en `BROUILLON`. Toute modification d'inscription supprime les poules déjà générées du tableau, qui doivent être régénérées.
* Passer un joueur au statut `FORFAIT` alors qu'un tableau est `ACTIF` attribue automatiquement la victoire par forfait (`WO`) à ses adversaires sur tous ses matchs non terminés (`PRET`, `EN_COURS`, `A_VALIDER`) ; les tables occupées sont libérées. Un joueur inscrit à un tableau `ACTIF` ne peut pas être supprimé.

---

## Critères d'acceptation (Gherkin)

```gherkin
Fonctionnalité : Gestion des joueurs et inscriptions multi-tableaux

  Scénario : Inscription d'un joueur respectant la limite de tableaux
    Étant donné un tournoi limité à 2 tableaux par joueur
    Et le joueur "Jean Dupont" déjà inscrit au "Tableau A"
    Quand je l'inscris au "Tableau B"
    Alors l'inscription est validée sans erreur

  Scénario : Alerte lors du dépassement de la limite de multi-inscription
    Étant donné un tournoi limité à 2 tableaux par joueur
    Et le joueur "Jean Dupont" déjà inscrit au "Tableau A" et au "Tableau B"
    Quand je tente de l'inscrire au "Tableau Loisirs"
    Alors le système affiche un avertissement "Limite de 2 tableaux atteinte pour ce joueur"
    Et me propose soit d'annuler, soit de forcer l'inscription

  Scénario : Import CSV d'une liste de joueurs
    Étant donné que je suis sur l'écran de gestion des joueurs
    Quand j'importe un fichier CSV valide contenant 24 joueurs et leurs tableaux respectifs
    Alors les 24 joueurs sont créés avec le statut "PRESENT"
    Et leurs inscriptions dans les tableaux correspondants sont enregistrées
```
