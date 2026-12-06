# 3. Conventions de Code, Lisibilité & Politique de Commentaires

## Code Auto-Documenté (Self-Documenting Code)

Le code doit se lire comme une spécification claire sans nécessiter d'explications annexes :

* **Nommage explicite et sans abréviation :**
  * *Variables & Propriétés :* Décrivent exactement la donnée contenue et son unité/type (`remainingFreeTableNumbers`, `setsToWinMatch`, `isPlayerCurrentlyPlaying`, `byeCountForFirstSeeded`). Les noms génériques (`data`, `item`, `list`, `res`, `temp`, `flag`, `obj`) sont proscrits.
  * *Fonctions & Méthodes :* Commencent par un verbe d'action précis décrivant l'effet ou le retour (`calculateHeadToHeadSetRatio()`, `routeLoserToRankingMatch()`, `validateSetScoreRules()`).
  * *Booléens :* Préfixés systématiquement par `is`, `has`, `can` ou `should` (`hasConsolationBracket`, `isFullRankingEnabled`, `canAssignMatchToTable`).
* **Fonctions courtes et atomiques :**
  * Une fonction ne doit pas dépasser **25 à 30 lignes** et doit conserver un seul niveau d'abstraction.
  * Toute condition logique complexe doit être extraite dans un prédicat privé au nom explicite (ex. `if (isTwoPointsLeadReached(winnerPoints, loserPoints))`).

## Politique Stricte sur les Commentaires

1. **Zéro commentaire narratif dans le corps des fonctions :** Si un bloc de code paraît complexe, il doit être extrait dans une fonction privée nommée explicitement plutôt que commenté.
2. **Zéro référence projet :** Il est formellement interdit de mentionner des identifiants de User Stories (`US-2.4`), des numéros de tickets, des noms d'auteurs ou des plans d'implémentation dans le code source.
3. **Documentation d'API publique uniquement (TSDoc / Javadoc) :** Les commentaires sont réservés aux interfaces publiques, ports hexagonaux et algorithmes mathématiques complexes. Ils doivent être **ultra-concis** et décrire uniquement **ce que fait le contrat**, ses entrées et ses sorties.

### Exemple Conforme

```typescript
/**
 * Calcule le nombre de matchs de barrage et d'exemptions pour un effectif de qualifiés donné.
 * Retourne { barrageMatchCount: 0, byeCount: qualifiedPlayerCount } si l'effectif est une puissance de 2.
 */
export function computeBarrageAndByeCounts(qualifiedPlayerCount: number): BarrageDistribution {
  const nearestLowerPowerOfTwo = Math.pow(2, Math.floor(Math.log2(qualifiedPlayerCount)));
  const barrageMatchCount = qualifiedPlayerCount - nearestLowerPowerOfTwo;
  const byeCount = nearestLowerPowerOfTwo - barrageMatchCount;

  return { barrageMatchCount, byeCount };
}
```
