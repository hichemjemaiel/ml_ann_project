# Explications du projet, partie par partie (en français simple)

Ce fichier est pour le groupe : il explique chaque partie du notebook avec des mots simples, les chiffres à retenir, et les questions que le prof peut poser.

**L'image à garder en tête :** on veut former le meilleur « élève » (un réseau de neurones) pour reconnaître un cancer du sein. On lui donne des exemples, on le note avec des examens blancs, et on garde des patientes cachées pour l'examen final.

---

## Partie 1 : les données

- 569 patientes. Pour chacune, 30 mesures du **noyau** des cellules de la tumeur (rayon, texture, périmètre, surface…), chaque mesure en 3 versions : **mean** (moyenne), **error** (variation), **worst** (les cellules les plus anormales).
- La réponse : **1 = malin** (cancer), 0 = bénin. On choisit 1 = malin car c'est ce qu'on veut détecter.
- 357 bénignes (63 %), 212 malignes (37 %). Aucune valeur manquante, aucun doublon.

**Question possible :** « Pourquoi l'accuracy ne suffit pas ? » → Un modèle qui dit toujours « bénin » aurait déjà 63 %. On regarde donc aussi le **recall** (combien de cancers on trouve) et le **F1**.

## Partie 2 : l'exploration

- Les cellules malignes sont **plus grosses** (rayon, périmètre, surface) et **plus déformées** (concavité, points concaves).
- Rayon, périmètre et surface disent presque la même chose (corrélation ≈ 0,99) : il y a beaucoup de **redondance**.
- Les valeurs extrêmes sont surtout chez les malignes.

## Partie 3 : le prétraitement

- On **garde** les valeurs extrêmes : ce sont de vraies mesures (souvent des cancers), pas des erreurs.
- On met **20 % des patientes de côté** pour l'examen final (le test), avec la même proportion de cancers (`stratify`).
- On met toutes les mesures **à la même échelle** (`StandardScaler`), calculée **sur le train seulement**, sinon le modèle « verrait » le test (fuite de données).
- La PCA montre que les deux classes sont presque séparées par une ligne : le problème est assez facile.

## Partie 4 : reproduire le modèle de l'article

- **C'est quoi un ANN ?** Des couches de neurones. Chaque neurone fait une somme pondérée de ses entrées puis une activation. Le réseau apprend en répétant : prédire → mesurer l'erreur → corriger les poids (backpropagation).
- On utilise `MLPClassifier` de scikit-learn, mis dans un `Pipeline` avec le scaler : la mise à l'échelle est refaite dans chaque pli, donc pas de fuite de données.
- Le modèle de l'article : 1 couche de **15 neurones**, activation **sigmoid**. Chez nous : **97,4 % d'accuracy** en validation croisée (l'article annonce **98,8 %**).
- Pourquoi la différence ? L'article utilise **un seul petit découpage** (environ 85 patientes de test), sans écart-type. Avec si peu de patientes, une erreur fait bouger le score de plus d'1 point. Nous, on donne une moyenne sur 5 plis.

**Question possible :** « Votre modèle est moins bon que l'article ? » → Non, notre mesure est plus fiable : c'est une moyenne sur 5 plis, et le test n'est jamais utilisé pour choisir.

**Question possible :** « Pourquoi la validation croisée ? » → Avec 455 patientes d'entraînement, un seul jeu de validation dépend trop du hasard. 5 plis = 5 examens blancs, donc une moyenne ± un écart-type.

## Partie 5 : la méthode Taguchi (notre innovation principale)

- **L'idée :** on veut régler 4 choses (neurones, activation, learning rate, alpha), avec 3 valeurs chacune. Tout tester = 3⁴ = **81 essais**.
- Taguchi donne un tableau malin, le **L9**, avec **9 essais seulement**, choisis de façon équilibrée (chaque valeur apparaît 3 fois, chaque paire de valeurs une fois).
- Pour chaque essai on calcule le **ratio S/N** (« plus grand est meilleur ») : il est élevé quand le modèle est **bon ET stable** sur les 5 plis.
- On regarde ensuite quel facteur change le plus le S/N (graphique des **effets principaux**), et on prend la meilleure valeur de chaque facteur.
- Résultat : **15 neurones, relu, learning rate 0,01, alpha 0,1**, F1 = 0,970. Le facteur le plus influent est le nombre de neurones, mais tous les effets sont petits.

**Image :** trouver la meilleure recette de gâteau avec 4 ingrédients et 3 quantités chacun, en faisant 9 gâteaux au lieu de 81.

**Questions possibles :**
- « Pourquoi L9 ? » → 4 facteurs à 3 niveaux : L9 est le plus petit tableau orthogonal qui les couvre.
- « C'est quoi le S/N ? » → Un score qui récompense à la fois une bonne moyenne et une faible variation.
- « Différence avec l'article ? » → L'article l'utilise pour un seul paramètre (le nombre de neurones) et ne calcule pas le S/N. Nous, sur 4 paramètres, avec le S/N.

## Partie 6 : Taguchi contre Grid Search et Random Search

- **Grid Search** : teste les 81 combinaisons (405 entraînements). Meilleur F1 = **0,973**.
- **Taguchi** : 50 entraînements, F1 = **0,970**, classé **7e sur 81**.
- **Random Search** avec le même budget (9 essais) : en moyenne 0,971, mais 0,964 avec une mauvaise graine (ça dépend de la chance).
- La différence entre Taguchi et Grid Search (0,003) est **beaucoup plus petite** que la variation entre les plis (≈ 0,02).

**Conclusion à dire :** « Taguchi trouve presque aussi bien que Grid Search avec 8 fois moins d'entraînements, et sans dépendre du hasard comme Random Search. »

**Limite :** Taguchi suppose que les facteurs n'interagissent pas beaucoup entre eux.

## Partie 7 : le modèle final et le seuil de décision

- Le modèle final est le meilleur en validation croisée : **30 neurones, relu, learning rate 0,001, alpha 0,1** (celui du Grid Search).
- Par défaut, on dit « cancer » si la probabilité ≥ 0,5. Mais **rater un cancer est plus grave qu'une fausse alarme**.
- On choisit un seuil plus bas, **0,20**, avec les données d'entraînement seulement (le plus haut seuil qui trouve au moins 98 % des cancers).
- Examen final (114 patientes) :
  - seuil 0,50 : **97,4 %**, 3 cancers ratés sur 42, 0 fausse alarme ;
  - seuil 0,20 : **98,2 %**, **2 cancers ratés**, toujours 0 fausse alarme.

**Question possible :** « Pourquoi ne pas choisir le seuil sur le test ? » → Ce serait tricher : le test sert seulement à la note finale. On choisit le seuil avec des prédictions « hors pli » sur l'entraînement.

## Partie 8 : comparaison avec d'autres modèles

- Régression logistique, SVM, KNN, arbre de décision et Random Forest, réglés de la même façon.
- L'ANN est premier en validation croisée (0,973), mais SVM (0,967) et régression logistique (0,964) sont très proches. L'arbre de décision est le plus faible (0,896).

## Partie 9 : le test de McNemar

- **Question :** l'ANN est-il *vraiment* meilleur, ou c'est le hasard ?
- On regarde seulement les patientes où les deux modèles ne sont pas d'accord. Si les deux sont aussi bons, chacun gagne environ la moitié de ces cas.
- Résultat : **p > 0,05** contre la régression logistique, le SVM, le KNN et la Random Forest → **pas de différence significative**. Seul l'arbre de décision est significativement moins bon.

**Conclusion critique à dire :** « Sur ce dataset, un ANN n'est pas significativement meilleur qu'une simple régression logistique. Une amélioration de 0,56 % comme dans l'article ne suffit pas à prouver qu'une méthode est meilleure. »

## Partie 10 : expliquer le modèle (XAI) et conclure

**L'idée :** un ANN est une « boîte noire ». Un médecin ne lui fera pas confiance s'il ne sait pas **pourquoi** il dit « cancer ». Le **XAI** (Explainable AI, IA explicable) sert à ouvrir cette boîte.

| Terme technique | En simple |
|---|---|
| XAI | Les méthodes qui expliquent les décisions d'un modèle |
| Importance par permutation | On mélange une mesure : si le modèle devient moins bon, c'est qu'il l'utilisait |
| SHAP | Pour chaque patiente, donne à chaque mesure sa « part » dans la décision |
| Valeur SHAP positive / négative | La mesure pousse vers **malin** / vers **bénin** |
| Explication globale | Ce que le modèle regarde en général (sur toutes les patientes) |
| Explication locale | Pourquoi le modèle a décidé ça pour **une** patiente |
| Background (fond) | 100 patientes du train qui servent de « référence moyenne » pour SHAP |

**Image :** SHAP, c'est comme partager l'addition d'un restaurant : chaque mesure paie sa part de la décision finale.

### 10.1 Importance par permutation

- On mélange une mesure au hasard (30 fois) et on regarde la baisse de la ROC-AUC sur le test.
- Les plus importantes sont surtout les mesures **worst** (texture, symétrie, concavité, périmètre…) : le modèle regarde les **cellules les plus anormales**.
- Les baisses sont petites (< 0,02) car beaucoup de mesures se ressemblent : si on en mélange une, le modèle utilise sa « jumelle ».

### 10.2 SHAP global (figures 14 et 15)

- Le graphique « beeswarm » : chaque point = une patiente du test. Rouge = valeur haute, bleu = valeur basse. À droite = pousse vers malin.
- Les 3 mesures les plus influentes : **`worst texture`** (0,054), **`mean concavity`** (0,041), **`worst symmetry`** (0,041).
- **8 mesures sur 10** sont les mêmes qu'avec la permutation : deux méthodes différentes disent la même chose.
- Les mesures de taille (rayon, périmètre, surface, corrélées à 0,99) **se partagent** l'importance.

### 10.3 Dépendance (figure 16)

- Pour les 3 mesures du top : **plus la valeur est haute, plus le modèle penche vers malin**.
- C'est cohérent avec l'exploration (Partie 2) : les tumeurs malignes ont une texture et une concavité plus élevées.

### 10.4 Explications locales (figures 17, une par patiente)

On explique pourquoi le modèle a **raté 2 cancers** (au seuil 0,20) :
- **Patiente 16** (p = 0,014) : sa `worst texture` (20,86) est basse, comme chez une patiente bénigne. Avec `worst symmetry` et `mean texture`, elle tire la décision vers bénin.
- **Patiente 87** (p = 0,054) : `worst symmetry` et `worst concavity` tirent vers malin, mais `compactness error` et `fractal dimension error` tirent **encore plus fort** vers bénin.

Pour comparer, deux cas clairs :
- **Patiente 108** (malin sûr, p = 1,00) : grande `worst area` et grand `radius error`.
- **Patiente 91** (bénin sûr, p = 0,00) : `fractal dimension error`, `compactness error` et `worst texture` tirent vers bénin.

### 10.5 ANN contre régression logistique (figure 18)

- La régression logistique est un modèle simple qu'on peut lire directement (ses coefficients).
- On compare l'importance SHAP de l'ANN avec les coefficients de la régression logistique : **corrélation de Spearman ρ = 0,918** (p ≈ 10⁻¹²).
- Donc les deux modèles regardent **presque les mêmes mesures**.

### 10.6 et 10.7 Résumé et conclusion

Tableau final des résultats (10.6) puis conclusion, limites et suite (10.7), résumées ci-dessous.

> **Question possible :** *Pourquoi SHAP en plus de la permutation ?*
> **Réponse :** La permutation donne seulement un score global. SHAP donne en plus le **sens** (malin ou bénin) et explique **chaque patiente**, par exemple les 2 cancers ratés.

> **Question possible :** *Le XAI prouve-t-il que l'ANN est meilleur ?*
> **Réponse :** Non. McNemar (Partie 9) ne montre pas de différence avec les modèles simples, et SHAP montre que l'ANN utilise les mêmes mesures que la régression logistique. Un modèle plus simple reste donc un choix défendable.

> **Question possible :** *Pourquoi le background SHAP vient du train ?*
> **Réponse :** Pour ne pas utiliser le test pour construire l'explication (pas de fuite de données). Le test sert seulement à être expliqué.

> **Question possible :** *SHAP dit-il ce qui cause le cancer ?*
> **Réponse :** Non. SHAP explique ce que **le modèle** utilise, pas la cause médicale.

### Conclusion

**Les 4 phrases à retenir :**
1. L'ANN atteint environ **97 à 98 %**, mais il n'est pas significativement meilleur que des modèles simples.
2. **Taguchi** donne presque le même résultat que Grid Search avec **8 fois moins** d'entraînements.
3. En **baissant le seuil**, on rate moins de cancers sans ajouter de fausses alarmes.
4. Le **XAI (SHAP)** montre que l'ANN utilise des mesures logiques (texture, concavité, symétrie), les mêmes que la régression logistique.

**Limites :** petit dataset d'un seul hôpital, test de 114 patientes (sur lesquelles SHAP est calculé), validation croisée faite une seule fois ; SHAP explique ce que le modèle utilise, pas la causalité médicale, et les variables corrélées se partagent l'importance.

**Suite possible :** validation croisée répétée, sélection de variables, test sur un autre dataset.

---

## Ce qui est « innovant » par rapport à l'article (à présenter en validation)

| Défaut de l'article | Ce qu'on fait | Partie |
|---|---|---|
| Un seul petit découpage, pas d'écart-type | Validation croisée, moyenne ± écart-type | 4 |
| Taguchi sur 1 seul paramètre, sans S/N | Taguchi L9 sur 4 paramètres, avec S/N et effets principaux | 5 |
| Pas de preuve que Taguchi est utile | Comparaison avec Grid Search et Random Search | 6 |
| Seulement l'accuracy | Seuil de décision pour rater moins de cancers | 7 |
| « +0,56 % » sans preuve | Test de McNemar | 9 |
| Modèle « boîte noire » | XAI : importance par permutation + SHAP global | 10.1, 10.2 |
| Pas d'explication par patiente | SHAP local : pourquoi les 2 cancers ont été ratés | 10.4 |
| Pas de comparaison d'interprétabilité | ANN vs régression logistique (ρ = 0,918) | 10.5 |
