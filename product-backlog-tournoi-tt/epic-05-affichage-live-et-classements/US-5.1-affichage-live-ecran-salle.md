# US 5.1 — Vue Spectateur / Écran Géant (Mode Kiosque)

## Description
**En tant que** joueur ou spectateur dans le gymnase,  
**Je veux** consulter en temps réel sur un grand écran (ou sur mon smartphone) l'occupation des tables, les matchs appelés, les poules et les arbres des tableaux,  
**Afin de** suivre l'avancement du tournoi et savoir quand je vais jouer.

---

## Règles de gestion
* Route publique `/t/{tournamentId}/live` accessible en lecture seule sans authentification.
* Mise à jour automatique en temps réel via SSE sans rechargement de la page ; après une coupure de connexion, l'écran se resynchronise seul.
* Interface optimisée pour grands écrans (TV / vidéoprojecteur) avec un mode **"Carrousel automatique"** (bascule automatique toutes les $X$ secondes entre les vues) et une navigation manuelle sur mobile :
  1. **Vue Tables & Appels :** Grille visuelle des tables `1` à `N` indiquant les matchs `EN_COURS` (et mettant en évidence les matchs nouvellement lancés depuis moins de 2 minutes).
  2. **Vue Poules :** Tableaux des scores et classements provisoires par poule.
  3. **Vue Tableaux :** Arbres graphiques des barrages, tableau principal, consolante et matchs de classement.

## Précisions de réalisation
* L'écran lit un instantané public (`GET /api/t/{tournamentId}/live`) et le recharge à chaque signal SSE public et à chaque retour de connexion.
* Carrousel : intervalle réglable par `?intervalle=N` (secondes, 15 par défaut, de 5 à 120), actif par défaut sur grand écran ; les vues sans contenu sont sautées.
* Un match appelé depuis moins de 2 minutes (horloge du serveur) est mis en évidence. Une table dont le score attend la validation affiche « Score en validation », sans le score.
* Les classements de poule sont provisoires tant que la poule n'est pas complète ; une égalité parfaite est signalée.
* La vue Tableaux montre l'avancement de chaque tableau et ses arbres graphiques (barrages, tableau principal, consolante, matchs de classement) ; le carrousel compte une étape par tableau ayant un arbre.

---

## Critères d'acceptation (Gherkin)

```gherkin
Fonctionnalité : Affichage Live en salle

  Scénario : Mise à jour instantanée lors du lancement d'un match
    Étant donné que l'écran géant du gymnase affiche la page "/t/{tournamentId}/live"
    Quand le Juge-Arbitre affecte le match "Bob vs David" à la "Table 6"
    Alors la "Table 6" s'affiche immédiatement sur "/t/{tournamentId}/live" avec les noms "Bob vs David" sans rafraîchissement manuel

  Scénario : Resynchronisation après une coupure Wi-Fi
    Étant donné que l'écran affiche "/t/{tournamentId}/live" et que la connexion est coupée pendant que deux matchs se terminent
    Quand la connexion revient
    Alors l'écran affiche l'état à jour des tables et des classements sans rechargement manuel
```
