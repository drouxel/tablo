# US 1.1 — Création et configuration générale du tournoi

## Description
**En tant que** Juge-Arbitre (JA),  
**Je veux** créer un tournoi en définissant ses ressources matérielles, ses règles globales et son mode de remontée des scores,  
**Afin de** préparer l'infrastructure logicielle avant le début des épreuves.

---

## Règles de gestion
* Le tournoi doit posséder un nom, une date et un nombre de tables compris entre `1` et `64`.
* La politique de multi-tableaux propose 3 modes :
  1. `UNLIMITED` : Un joueur peut s'inscrire dans autant de tableaux qu'il le souhaite.
  2. `MAX_N` : Un joueur est limité à $N$ tableaux maximum (ex. max 2 tableaux).
  3. `EXCLUSIVE_GROUPS` : Certains tableaux sont marqués comme incompatibles entre eux (ex. Tableau A et Tableau B joués simultanément).
* Le mode de remontée des scores propose 3 options :
  1. `QR_CODE` : Saisie mobile uniquement via le QR code fixe de la table.
  2. `PAPER_SHEET` : Impression de feuilles de match papier et saisie directe par le JA.
  3. `HYBRID` : Activation simultanée des QR codes de table et de l'impression des feuilles de match.
* Un code PIN ou mot de passe administrateur est défini à la création pour sécuriser l'accès au panneau Juge-Arbitre.
* Chaque tournoi reçoit un identifiant public (`tournamentId`) qui préfixe toutes ses routes.
* La création d'un tournoi est libre par défaut ; si l'instance définit `INSTANCE_CREATION_KEY`, le formulaire exige cette clé.

---

## Critères d'acceptation (Gherkin)

```gherkin
Fonctionnalité : Création et configuration d'un tournoi

  Scénario : Création réussie d'un tournoi avec initialisation des tables
    Étant donné que je suis sur l'écran de création d'un tournoi
    Quand je saisis le nom "Tournoi Interne Automne" et la date "2026-11-28"
    Et que je définis le nombre de tables à 12
    Et que je choisis la politique multi-tableaux "MAX_N" avec N = 2
    Et que je sélectionne le mode de remontée des scores "HYBRID"
    Et que je valide le formulaire avec un code PIN administrateur
    Alors le tournoi est enregistré en base de données
    Et 12 tables numérotées de 1 à 12 sont créées avec le statut "LIBRE"
    Et chaque table dispose d'une route dédiée "/t/{tournamentId}/table/{numero}"
```
