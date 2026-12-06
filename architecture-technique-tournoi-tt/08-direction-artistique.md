# 8. Tablo — Direction Artistique

Tablo est un logiciel de gestion de tournois de tennis de table. Il sert deux publics, sur deux écrans : le **juge-arbitre**, sur desktop, qui pilote le tournoi (tableaux, appels, tables, validation des scores), et les **joueurs et arbitres**, sur mobile, qui saisissent les scores de manches au bord de la table.

**Le nom** réunit *table* et *tableau* : Tablo gère les tables de la salle et les tableaux du tournoi.

## Le concept : la table

Toute la direction artistique part de l'objet le plus reconnaissable du sport : **la table bleue, ses lignes blanches et la balle orange**.

* **Le bleu table** (`table`) est la couleur de marque et de l'action principale. C'est un bleu franc, institutionnel, qui inspire confiance : celui des tables de compétition.
* **Les lignes blanches** deviennent la grille de l'interface : des séparateurs fins (`line`), des alignements stricts, aucun ornement.
* **L'orange balle** (`ball`) est rare et a un sens précis : **le direct**. Un match en cours, un match qui vient d'être appelé sur une table. Si quelque chose est orange, c'est que ça se passe maintenant.

Le résultat doit évoquer un outil d'arbitrage officiel, pas une application de loisir : sobre, précis, rapide.

## Principes

1. **Une action principale par écran.** Un seul bouton `table` plein par vue. Le reste est secondaire ou discret.
2. **Le score d'abord.** Sur mobile, les chiffres occupent l'écran (`score-xl`, 128 px). Sur desktop, les scores sont alignés en chiffres tabulaires (`data`) pour se lire en colonne.
3. **L'état se voit sans lire.** Chaque statut de match a une couleur, une icône et un libellé — jamais la couleur seule.
4. **Des cibles faites pour le bord de table.** Sur mobile : 48 px minimum (`space-7`) pour toute cible, 64 px minimum (`space-8`) pour les champs et boutons de saisie des manches. Les mains sont moites, le joueur est essoufflé.
5. **Corriger plutôt que confirmer.** Chaque manche reste modifiable jusqu'à l'envoi, sans boîte de dialogue ; un bouton « Effacer la dernière manche » reste toujours visible. Les confirmations sont réservées aux actions irréversibles (valider un match, déclarer un forfait).
6. **Densité sur desktop, respiration sur mobile.** Le juge-arbitre veut tout voir d'un coup d'œil (grille des tables, file d'appel) ; le joueur veut une seule chose à la fois.

## Ton et rédaction

* Phrases courtes, à l'impératif pour les actions : « Valider le match », « Appeler les joueurs », « Effacer la manche ».
* Vocabulaire officiel FFTT : juge-arbitre, poule, tableau, manche (ou set), forfait.
* Pas de point d'exclamation, pas d'emoji, pas d'humour dans l'interface.
* Les noms s'écrivent Prénom NOM dans les feuilles de match (`Lucas MARTIN`), Prénom Nom ailleurs.
* Nombres : `11-7` pour une manche, `3 – 1` (tiret demi-cadratin) pour le score en manches, `T07` pour une table.

## Couleur

Deux thèmes, mêmes noms de tokens :

* **Clair** (thème par défaut) : pour le desktop du juge-arbitre, dans des gymnases très éclairés.
* **Sombre** : proposé par défaut sur mobile pour l'écran de saisie (lisibilité, batterie), commutable partout.

| Rôle | Token | Règle |
| --- | --- | --- |
| Fond / surfaces | `bg`, `surface`, `surface-sunken` | 90 % de l'écran. Neutres froids légèrement bleutés. |
| Texte | `ink`, `ink-muted`, `ink-subtle` | Trois niveaux, pas plus. |
| Marque & action | `table`, `table-hover`, `table-soft`, `on-table` | Bouton principal, liens, sélection, onglet actif. |
| Direct | `ball`, `ball-ink`, `ball-soft`, `on-ball` | Uniquement ce qui est en cours. Texte sur `ball` en `on-ball`, jamais en blanc. |
| États | `success`, `warning`, `danger` (+ `-soft`) | Terminé / à surveiller / bloquant. Toujours avec une icône. |
| Structure | `line`, `line-strong`, `control-border` | Les contours de champs utilisent `control-border` (≥ 3:1). |

Tous les textes respectent 4,5:1 sur leurs fonds dans les deux thèmes ; la note de chaque token précise sur quels fonds il est lisible.

## Typographie

* **Geist** (`sans`) pour toute l'interface : géométrique, neutre, excellente à petite taille.
* **Barlow Condensed** (`score`) pour les scores et les numéros de table : étroite, sportive, lisible de loin — c'est la typo du tableau d'affichage.
* **Geist Mono** (`mono`) pour les données alignées : scores de manches, horaires.

Les trois familles sont libres de droits. Activer toujours les chiffres tabulaires (`font-variant-numeric: tabular-nums`) dans les tableaux.

## Mise en page

**Desktop (juge-arbitre)** : barre latérale de navigation à gauche (Tournoi, Tableaux, Tables, Joueurs), zone de travail en colonnes. Marges `space-6`, grille de 12 colonnes, gouttières `space-5`. L'écran central est la **grille des tables** : on voit en temps réel quelles tables sont libres, occupées ou en retard.

**Mobile (joueurs, arbitres, spectateurs)** : une colonne, marges `space-4`. L'écran de saisie du score d'une table (`/t/:id/table/:n`) occupe tout l'écran, sans navigation, en mode sombre : une ligne par manche, deux champs numériques, un seul bouton principal « Envoyer le score au juge-arbitre ». La vue spectateur (`/t/:id/live`) propose une navigation par onglets en bas (Tables, Poules, Tableaux).

Formes : coins `radius-md` (10 px) pour boutons et cartes, `radius-lg` pour les grandes zones tactiles. Pas d'ombre au repos : les cartes se détachent par un contour `line` ; `shadow-2` uniquement pour ce qui flotte (menus, feuilles).

## Iconographie

Icônes linéaires, trait 1,75 px, coins arrondis, grille de 24 px — la bibliothèque open source **Lucide**. Toujours accompagnées d'un libellé, sauf dans les barres d'outils où une infobulle est présente. Pas d'illustrations ni de mascottes.

Pictos clés : `play` (en cours), `check` (terminé), `clock` (en attente), `megaphone` (appel), `undo-2` (effacer la dernière manche).

Statuts de match, proposition à valider avec le design :

| Statut | Icône | Couleur | Libellé |
| --- | --- | --- | --- |
| `EN_ATTENTE` | `clock` | `ink-muted` | En attente |
| `PRET` | `megaphone` | `table` | À appeler |
| `EN_COURS` | `play` | `ball` | En cours |
| `A_VALIDER` | `clipboard-check` | `warning` | À valider |
| `TERMINE` | `check` | `success` | Terminé |

## Mouvement

Discret et fonctionnel : 150 ms pour les survols, 200 ms pour l'ouverture d'une feuille. Une seule animation signature : la **pastille live** (`ball`) qui pulse doucement sur les matchs en cours. L'envoi d'un score déclenche un bref retour haptique sur mobile. Respecter `prefers-reduced-motion`.

## Logo

Le logo associe un **symbole** et un **logotype**.

* **Le symbole** dessine un tableau de tournoi : deux joueurs entrent, un seul avance, et celui qui avance est la balle orange. Trait en `table`, balle en `ball`, extrémités arrondies.
* **Le logotype** « tablo » s'écrit toujours en minuscules, en Geist Bold, approche serrée (−5,5 %). Dans le texte courant, le nom s'écrit Tablo.
* **L'icône d'application** reprend le symbole seul, en blanc sur un carré `table` arrondi, balle orange.

Règles :

* Zone de protection : un diamètre de balle tout autour du logo.
* Taille minimale : 20 px de haut à l'écran, 8 mm en impression. En dessous, le symbole seul (favicon).
* Sur fond sombre : symbole en `table` du thème sombre (`#6b9bff`) et balle `ball` sombre, logotype en `ink` sombre. En monochrome : tout en encre ou tout en blanc.
* Jamais de dégradé, d'ombre, de contour ajouté, ni de balle à la place du « o ».

Les fichiers sont dans le groupe d'assets **Logos**. Le logotype n'existe pas encore en vectoriel : il faut le vectoriser depuis Geist Bold (police libre) avant toute impression.

## Mise en œuvre technique

### Tokens

* Les tokens sont des **propriétés CSS personnalisées** définies dans `apps/web/src/styles/tokens.css` : `--color-*`, `--space-*`, `--radius-*`, `--shadow-*`, `--font-*`, `--text-*`. Un seul fichier source ; aucun code couleur en dur dans les composants.
* Le thème clair est la valeur par défaut. Le thème sombre s'active par `[data-theme='dark']` sur `<html>`. La route de saisie mobile (`/t/:id/table/:n`) demande le thème sombre par défaut ; le choix de l'utilisateur est mémorisé et prioritaire.
* Échelle d'espacement : `space-1` 4 px, `space-2` 8 px, `space-3` 12 px, `space-4` 16 px, `space-5` 24 px, `space-6` 32 px, `space-7` 48 px, `space-8` 64 px.
* **Valeurs fournies par la DA :** `#6b9bff` (`table` sombre), `space-7` = 48 px, `space-8` = 64 px, `radius-md` = 10 px, `score-xl` = 128 px. **Valeurs dérivées :** les autres teintes et pas de l'échelle sont des valeurs provisoires qui respectent les contrastes exigés ; elles sont à remplacer par l'export de tokens du fichier de design dès qu'il est disponible, sans changer les noms.
* Les contrastes (4,5:1 pour le texte, 3:1 pour `control-border`) sont vérifiés par un test automatisé sur les deux thèmes.

### Polices et hors-ligne

L'application doit fonctionner sans accès Internet dans le gymnase : **les polices sont embarquées dans le bundle** (paquets `@fontsource`), jamais chargées depuis Google Fonts. Seules les graisses et sous-ensembles utilisés sont embarqués, pour tenir le budget de la route de saisie mobile.

### Icônes

Lucide, importé icône par icône (aucun import global) pour tenir le budget de bundle de `/t/:id/table/:n`.

### Accessibilité

* Jamais la couleur seule : chaque statut associe couleur, icône Lucide et libellé.
* Cibles tactiles mobiles : 48 px minimum ; champs et boutons de saisie des manches : 64 px minimum.
* `prefers-reduced-motion` désactive la pulsation de la pastille live et les transitions.

### Logo et favicon

Le symbole est livré en SVG dans `apps/web/public/` (favicon, icône de PWA). Le logotype ne doit être utilisé en impression qu'après vectorisation depuis Geist Bold.

## Arbitrage entre la DA et le backlog

Le backlog fait foi : la DA est alignée sur les user stories.

| Élément initial de la DA | Décision |
| --- | --- |
| Pointage point par point, « Annuler le dernier point », indicateur de service (`circle-dot`) | Retiré. Le score est saisi manche par manche en fin de match (US 4.1). |
| Onglets mobiles « Mes matchs », « Scorer » | Retirés. L'accès `/t/:id/table/:n` reste anonyme et sans navigation. |
| Onglet mobile « Tableaux » | Conservé sur la vue spectateur, avec « Tables » et « Poules » (US 5.1). |
| Navigation desktop « Litiges » et picto `flag` | Retirés. Aucune gestion des litiges au backlog. |
| Champ « licence » | Retiré. Le modèle `Player` reste inchangé (US 1.3). |
| « T07 » pour une table | Conservé, affichage seulement. |
| Thème sombre par défaut à la saisie mobile | Conservé. |

## Maquettes

Les maquettes sont dans `product-backlog-tournoi-tt/maquettes/`. Elles servent de référence visuelle (structure, composants, typographie, densité). Le périmètre fonctionnel reste celui du backlog et de l'ADR-017.

| Maquette | Usage | Écarts avec le backlog |
| --- | --- | --- |
| Desktop · Salle (juge-arbitre) | Référence de la coque admin (barre latérale, carte du tournoi, en-têtes) et de la grille des tables. | **Hors périmètre actuel :** tuile et navigation « Litige(s) », navigation « Appels », recherche par licence, alerte « score contesté », nom du juge-arbitre, lieu du tournoi. **Livré (tranche 4) :** file d'appel et bouton « Affecter » (US 3.1, 3.2), tuile « Matchs joués ». **Sans US :** statut de table « Retard », tuile « En retard », alerte « joueur absent depuis N min ». |
| Desktop · Tableau final | Référence de l'arbre de tableau (US 2.4, 5.1) : colonnes de tours, cartes de match, état du match, onglets Poules / Tableau final et par catégorie. | **Sans US :** bouton « Publier les résultats ». L'export PDF correspond à l'US 5.2. |
| Mobile · Mes matchs | Aucun. | Retirée par l'ADR-017 (accès anonyme, pas d'identification du joueur). |
| Mobile · Saisie du score | Palette sombre et typographie mobile uniquement. | **Contredit l'ADR-017 :** pointage point par point, service, « Annuler », « Signaler ». Adaptée en saisie des manches (US 4.1, tranche 4). |
| Mobile · Validation du match | Récapitulatif des manches et score en grand. | **Contredit l'US 4.2 :** double validation par les deux joueurs et « Contester le score ». Seul le juge-arbitre valide : la page affiche le résultat transmis en attente de validation (tranche 4). |
