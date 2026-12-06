# Maquette : nouvelles matières Mojilab (ne pas fusionner)

Page autonome : `index.html` (ouvrir dans un navigateur, rien à installer).
Films : `films/1-grille.mp4` (grille et curseur de teinte), `films/2-comparer.mp4` (or, cristal,
bulle, gelée : la lumière suit la souris), `films/3-vivants.mp4` (effets vivants, puis « moins
d'animations »), `films/4-brushes.mp4` (dessin dans la zone avec plusieurs brushes, puis
changement de matière). Capture : `capture.png`.

Les films ont été tournés dans un Chromium sans carte graphique (rendu logiciel). Ils sont donc
plus saccadés qu'un vrai téléphone.

## Ce qu'on voit

29 matières en 4 familles, toutes appliquées au même sticker (cœur, trait libre, petit visage), sur
fond clair et sur fond sombre :

| Famille | Matières |
|---|---|
| Simples | `powder` (mat poudré), `watercolor` (aquarelle), `marker` (feutre strié), `papercut` (papier découpé), `pixel` (pixel rétro) |
| Complexes | `gold`, `copper`, `crystal`, `enamel`, `marble`, `wood`, `denim`, `knit`, `soap` (bulle de savon), `jelly` (gelée à bulles) |
| Particules | `glitter`, `stardust`, `bubbles`, `petals`, `embers`, `snow` |
| Effets vivants | `lava`, `fire`, `water`, `aurora`, `plasma`, `smoke`, `inkflow`, `galaxy` |

Chaque carte indique un **coût estimé sur téléphone** (léger / moyen / lourd, d'après le nombre de
bruits et de lectures de texture par pixel) et si la matière **reste belle en image fixe**. Ces deux
valeurs sont des estimations : à mesurer sur un téléphone d'entrée de gamme avant de choisir.

Puis **17 brushes** (famille « Brushes »), qui changent la *forme du trait* ; la matière choisie
s'applique ensuite par-dessus, n'importe laquelle :

| Groupe | Brushes |
|---|---|
| Formes de pointe | `round`, `flat` (plat biseauté), `taper` (effilé), `square` (marqueur carré) |
| Texturés | `chalk` (craie/fusain), `bristle` (pinceau à poils), `airbrush`, `sponge` |
| Tampons | `stars`, `hearts`, `dots`, `petals`, `scales` |
| Spéciaux | `ribbon` (ruban qui se tord), `double` (néon double), `stitch` (couture), `speed` (vitesse) |

Une **zone de dessin** permet d'essayer : chaque trait garde son brush, Annuler / Tout effacer.

Recommandées pour une première vague : aquarelle, or, cristal, laine, gelée à bulles, poussière
d'étoiles, neige, aurore, galaxie.

## Choix techniques (pour que ce soit réalisable dans `render/engine.ts`)

- **Même méthode que le moteur actuel.** Le dessin donne un masque (matière) et une couche d'encre ;
  le masque flouté donne une carte de hauteur ; un shader WebGL lit la pente comme une normale et
  éclaire selon la matière. Chaque nouvelle matière est une branche de plus dans ce shader.
- **Un seul contexte WebGL pour toute la page.** Chaque vignette visible est dessinée à son tour,
  puis recopiée dans ses canevas 2D (comme le moteur le fait déjà pour plusieurs stickers).
- **Textures calculées une seule fois** : masque, flou fin (≈ 6 px), flou moyen (≈ 16 px), encre, et
  un **halo large** (≈ 30 px) qui permet aux effets de déborder du dessin (feu, fumée, aquarelle qui
  bave, électricité, neige posée, ombre du papier). Le moteur calcule déjà un halo pour `glow` ; il
  faudrait seulement le passer au shader. Ici les flous sont faits en JS (flou boîte en 3 passes)
  plutôt qu'avec `ctx.filter`, pour donner le même résultat partout.
- **Particules en Canvas2D, par-dessus** (paillettes et éclats, poussière d'étoiles, bulles, pétales,
  braises, neige), comme la couche de mouvement actuelle. Elles partent du bord, du dessus ou de
  l'intérieur du dessin (points tirés une fois du masque).
- **Cadence** : 30 images/s au plus ; seules les vignettes à l'écran sont dessinées
  (IntersectionObserver) ; rien quand l'onglet est caché ; la comparaison ouverte met la grille en
  pause.
- **Image fixe** si `prefers-reduced-motion` (ou le bouton « Moins d'animations ») : un temps figé
  choisi pour être beau (l'encre à mi-chemin, la neige déjà posée) et des particules pré-calculées,
  dessinées une fois.
- **Lumière** : suit la souris ; sur téléphone, l'inclinaison (bouton « Inclinaison », qui demande
  l'accord sur iPhone) ; sinon une lente orbite. Les métaux et le cristal en tirent leurs reflets.
- **Brushes = seulement le masque.** Le geste est rééchantillonné tous les 2 px avec sa direction,
  sa place dans le trait (0 à 1) et sa vitesse ; chaque brush dessine le masque en Canvas2D à partir
  de ces points (tampons, poils, spray…), puis tout le reste est inchangé (flous, shader). Coût : rien
  à chaque image, seulement au tracé. Les flous sont alors faits sur une grille deux fois plus petite
  puis agrandis (ils sont lisses), pour suivre le doigt. L'aléa (grain, spray) est tiré d'une graine
  fixe par trait : le même trait se redessine pareil partout.
- **Aucune image venue d'un utilisateur** : comme aujourd'hui, tout est dessiné à partir de mots et
  de nombres vérifiés.

## Ce qu'il faudrait côté serveur (rien n'est codé ici)

Aujourd'hui `MojilabRecipes.MATS` (Java) et `MATS` dans `recipe.ts` acceptent 9 matières, et le
format est en version 1. Proposition :

1. **Ajouter les nouveaux mots à `MATS`** (des deux côtés, mêmes listes) :
   `powder, watercolor, marker, papercut, pixel, gold, copper, crystal, enamel, marble, wood, denim,
   knit, soap, jelly, glitter, night, coal, ice, lava, fire, water, aurora, plasma, smoke, inkflow,
   galaxy`. (`night`, `coal` et `ice` sont les bases de la poussière d'étoiles, des braises et de la
   neige.)
2. **Un nouveau champ `fx`** pour les particules, indépendant de la matière :
   `none | sparkle | stardust | bubbles | petals | embers | snow`. On peut ainsi mettre des pétales
   sur du verre ou de la neige sur de l'or.
3. **Passer le format en version 2** pour toute recette qui utilise une nouvelle matière ou `fx`.
   Raison : un téléphone resté en version 1 ne connaît pas ces mots ; son moteur ferait
   `MATS.indexOf(mat) = -1` et dessinerait du néon. Avec `v: 2`, `canDraw` renvoie faux et le
   téléphone propose de se mettre à jour, ce qui est déjà prévu. Le serveur accepte `v` 1 ou 2 ;
   en version 1, seules les 9 matières actuelles restent permises ; en version 2, les deux listes.
   Les recettes déjà enregistrées ne changent pas.
4. **Brushes : un mot `b` par trait** (`items[].b`), dans
   `round | flat | taper | square | chalk | bristle | airbrush | sponge | stars | hearts | dots |
   petals | scales | ribbon | double | stitch | speed` (absent = `round`, comme aujourd'hui).
   Pas besoin de stocker la pression ou le temps : si le téléphone enregistre les points à
   intervalle fixe, l'écart entre deux points donne la vitesse (brush `speed`). Le serveur vérifie
   le mot comme les autres. Également en version 2.
5. Rien d'autre : pas de nouvelle table, la recette reste un petit JSON. La limite de taille ne
   bouge pas.

## Ce qui reste à vérifier

- Les vrais coûts sur un téléphone modeste (surtout lave, feu, fumée, encre) : il faudra peut-être
  réduire les octaves du bruit, ou dessiner ces matières en plus petit puis agrandir.
- L'export GIF des matières qui débordent du dessin (feu, fumée) : il faut garder une marge.
- Les brushes à texture fine (aérographe, craie, éponge) en petit format : à tester ; le flou de
  la carte de hauteur peut les adoucir trop.
- La lisibilité en très petit (réaction dans une conversation) : tissage du jean, mailles et
  facettes deviennent du bruit sous ~48 px.
