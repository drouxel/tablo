# US 1.2 — Impression en masse des QR Codes de tables

## Description
**En tant que** Juge-Arbitre,  
**Je veux** générer et imprimer en un clic un document prêt à découper contenant les QR codes de toutes les tables du tournoi,  
**Afin de** les positionner sur chaque table avant l'arrivée des joueurs.

---

## Règles de gestion
* Chaque QR code encode l'URL complète construite à partir de `PUBLIC_BASE_URL` + `/t/{tournamentId}/table/{table_number}` (ex. `http://192.168.1.50:3000/t/0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b/table/4`).
* L'URL de base doit être modifiable depuis les paramètres du tournoi avant impression (pratique lors du changement de réseau Wi-Fi).
* La mise en page d'impression (CSS `@media print` ou génération PDF) doit afficher une grille propre au format A4 (4 ou 6 étiquettes par page) avec repères de découpe.
* Chaque étiquette comporte :
  * Le nom du tournoi.
  * Le numéro de la table en très gros caractères (`TABLE 4`).
  * Le QR code haute lisibilité.
  * L'URL écrite en clair sous le QR code, sur deux lignes si nécessaire (en cas de problème de caméra).

---

## Critères d'acceptation (Gherkin)

```gherkin
Fonctionnalité : Impression en masse des QR Codes de tables

  Scénario : Génération de la planche d'impression pour 12 tables
    Étant donné un tournoi "0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b" configuré avec 12 tables et l'URL de base "http://192.168.1.50:3000"
    Quand je clique sur le bouton "Imprimer tous les QR Codes des tables"
    Alors une vue d'impression ou un PDF A4 est généré avec 12 étiquettes numérotées de "TABLE 1" à "TABLE 12"
    Et le QR code de l'étiquette "TABLE 4" pointe exactement vers "http://192.168.1.50:3000/t/0192f3a4-7b1c-7d2e-8f3a-5c6d7e8f9a0b/table/4"
    Et cette URL est affichée lisiblement sous le QR code
```
