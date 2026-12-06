# 6. Definition of Done (DoD) Technique

Une fonctionnalité n'est considérée comme **Terminée (Done)** et fusionnable sur la branche principale que si l'ensemble des critères ci-dessous est validé :

1. **Conformité Architecturale & SOLID :** Le code respecte le découpage hexagonal et les règles de dépendance entre packages (aucun import d'infrastructure ni de framework dans `domain` et `application`).
2. **Propreté & Auto-Documentation :** Les noms de variables, fonctions et types sont explicites. Aucun commentaire narratif ni aucune référence à une User Story ou un ticket n'est présent dans le code source.
3. **Qualité Statique :** Le formatage (`Prettier`) et les règles de lint (`ESLint` / `SonarJS`) passent sans erreur ni avertissement.
4. **Couverture de Tests :** Les tests unitaires, d'intégration et E2E associés sont implémentés, passent au vert dans la CI et respectent les seuils de couverture définis (`>= 95%` sur le domaine, `>= 80%` sur l'infrastructure, `>= 80%` sur la logique du front).
5. **Documentation & Diagrammes à jour :** Tout nouvel élément fonctionnel, changement d'état ou nouveau flux est accompagné de sa documentation Markdown et de la mise à jour des diagrammes Mermaid (machine à états et séquence) dans la même Pull Request. Toute décision d'architecture nouvelle ou modifiée est consignée dans `07-decisions-architecturales.md`.
