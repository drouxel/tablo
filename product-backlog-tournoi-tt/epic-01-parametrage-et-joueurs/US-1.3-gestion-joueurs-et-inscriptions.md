# US 1.3 — Gestion des joueurs et inscriptions multi-tableaux

## Description
**En tant que** Juge-Arbitre,  
**Je veux** ajouter des joueurs manuellement ou par import CSV et les inscrire à un ou plusieurs tableaux selon les règles du tournoi,  
**Afin de** constituer rapidement les listes d'engagés.

---

## Règles de gestion
* Un joueur est défini par : `Nom`, `Prénom`, `Niveau / Points internes` (numérique optionnel, défaut = `0`, utilisé pour le seeding des poules) et `Statut` (`PRESENT`, `ABSENT`, `FORFAIT`).
* L'import accepte un fichier CSV (ou un tableau collé depuis Google Sheets) de n'importe quelle structure, notamment l'export d'un formulaire Google Forms. Un assistant demande d'associer les colonnes (Nom, Prénom, Nom complet, Niveau, Tableau(x), Ignorer) et les valeurs de la colonne « Tableau » aux tableaux existants ; il propose une association automatique (intitulés, accents, casse, fautes de frappe) mémorisée pour le même formulaire. Séparateur, en-tête et encodage (UTF-8 ou Windows-1252) sont détectés. La colonne de présence, le téléphone, le courriel et l'horodateur sont ignorés. L'ancien format `Nom;Prenom;Niveau;Tableaux` reste reconnu automatiquement.
* Deux lignes de même nom et prénom (sans tenir compte de la casse, des accents et des espaces) donnent un seul joueur : la première ligne est gardée, les suivantes sont signalées dans l'aperçu. Les lignes vides sont ignorées ; le juge-arbitre peut écarter une ligne.
* L'import est **tout ou rien** : si une ligne reste en erreur (nom ou prénom manquant, niveau non numérique, tableau inconnu ou déjà lancé, joueur déjà présent dans le tournoi, politique multi-tableaux dépassée), aucun joueur n'est créé et les erreurs sont listées par numéro de ligne du fichier d'origine. Si seules des violations de la politique multi-tableaux sont en cause, le JA peut importer en les forçant.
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
