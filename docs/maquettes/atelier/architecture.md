# Mojilab : comment ça marche (plan technique)

> Plan pour la mise en œuvre, à valider avec la maquette. Rien de ceci n'est encore codé.
> Il suit les modèles déjà en place dans le dépôt : Spring + Flyway + PostgreSQL côté serveur,
> React/TS/Vite côté écran, coque Capacitor par appli, mises à jour depuis notre propre serveur.

## 1. En une image

```mermaid
flowchart LR
  subgraph Telephone["Téléphone"]
    ML["Mojilab<br/>(atelier, marché, export)"]
    MC["MemoChat<br/>(conversation)"]
    R["Moteur de rendu partagé<br/>features/mojilab/render"]
    L[("Copie locale<br/>IndexedDB")]
    ML --> R
    MC --> R
    ML <--> L
  end
  subgraph Serveur["Serveur (Spring)"]
    API["/api/mojilab/*"]
    DB[("PostgreSQL<br/>créations · marché · pris")]
    CHAT["MemoChat : messages et réactions"]
  end
  ML -- "recettes (JSON)" --> API
  API --> DB
  ML -- "Envoyer" --> CHAT
  MC -- "Enregistrer dans mes stickers" --> API
```

**Idée centrale.** Une création n'est pas une image : c'est une **recette**, un petit JSON qui décrit
les traits, la matière, la couleur et l'animation. Le téléphone la redessine avec le moteur de
rendu. Le PNG ou le GIF ne sont fabriqués qu'à l'export, sur le téléphone.
- C'est **léger** : quelques kilo-octets par création.
- C'est **net** à toutes les tailles.
- On peut **améliorer le rendu plus tard** sans rien migrer : tous les stickers en profitent.
- C'est **sûr** : on n'affiche jamais une image ou du HTML venus d'un utilisateur, seulement nos
  propres dessins, à partir de valeurs vérifiées.

## 2. Où vit l'état (source de vérité)

| Donnée | Vérité | Copie |
|---|---|---|
| Mes créations | Serveur, une ligne par création, **propriétaire = un compte** | IndexedDB du téléphone, pour créer hors connexion |
| Marché commun | Serveur : un dépôt est une copie figée de la recette | aucune (lue en ligne) |
| Sticker envoyé dans MemoChat | Le message porte une **copie figée** de la recette | — |
| Réactions récentes | Le téléphone (préférence personnelle) | — |
| Droit au clavier WuOS | Serveur (compte n°1 seulement, comme `chat/GuardianOnly`) | — |

Les copies figées comptent : si je modifie ou supprime ma création, le sticker déjà envoyé et ce
que l'autre a déjà pris ne changent pas.

## 3. La recette (format versionné)

```json
{ "v": 1, "kind": "sticker", "mat": "gummy", "hue": 345, "glow": false, "neon": false,
  "shadow": true, "anim": "beat",
  "items": [ { "k": "fill", "l": "mat", "p": [2048,1024, 2100,1100, …], "w": 0, "c": null, "part": null } ] }
```
- Points **entiers de 0 à 4095** : c'est compact, et il n'y a ni nombres flottants ni valeurs
  infinies à valider.
- Énumérations fermées : `mat`, `anim`, `k`, `l`, `part`. La couleur d'encre est prise dans une
  palette fermée, jamais une chaîne CSS libre.
- **Limites** : au plus 300 éléments, 6 000 points au total et 64 Ko. Au-delà, le serveur refuse
  avec une erreur stable, du même style que `KaomojiError`.
- Le **kaomoji** suit la même logique : `{ "v":1, "kind":"kao", "sel":[…], "hue", "life", "exit", "look" }`.
  On reprend les règles et les listes de `KaomojiService` (signes, vies, sorties).
- **Version** : `v` permet de faire évoluer le format. Un téléphone qui reçoit une version qu'il ne
  connaît pas affiche la petite image de secours (§ 6) et propose la mise à jour, sans planter.

## 4. Serveur (`backend/.../mojilab/`)

Même découpage que `kaomoji/` : un contrôleur, un service, les erreurs, les DTO, des tests.

**Tables** (migration Flyway, numéro suivant le dernier, actuellement V83) :
- `mojilab_creation` : `id`, `owner_id`, `kind`, `recipe jsonb`, `recipe_v`, `thumb` (petite image
  de secours, ≤ 24 Ko), `client_id uuid`, `created_at`, `updated_at`, `deleted_at`.
  Contrainte unique `(owner_id, client_id)` : renvoyer la même création deux fois ne crée pas de doublon.
- `mojilab_market` : `id`, `deposited_by`, `kind`, `recipe jsonb` (copie figée), `thumb`,
  `deposited_at`, `withdrawn_at`.
- `mojilab_taken` : `(market_id, user_id)` unique. Un même dépôt ne peut être pris qu'une fois par personne.
- Index sur `owner_id`, `updated_at` (synchro) et `deposited_at` (marché).

**Points d'entrée** (tous protégés par la session, avec des réponses en DTO, jamais les entités) :

| Méthode | Chemin | Règle |
|---|---|---|
| GET | `/api/mojilab/creations?since=…&page=…` | les miennes seulement, paginé |
| PUT | `/api/mojilab/creations/{clientId}` | créer ou mettre à jour, idempotent ; propriétaire seulement |
| DELETE | `/api/mojilab/creations/{clientId}` | suppression douce ; propriétaire seulement |
| GET | `/api/mojilab/market?page=…` | ce qui est déposé et non retiré |
| POST | `/api/mojilab/market` | déposer une de **mes** créations (copie figée) |
| DELETE | `/api/mojilab/market/{id}` | retirer **mon** dépôt |
| POST | `/api/mojilab/market/{id}/take` | prendre : copie dans mes créations, une seule fois |
| POST | `/api/mojilab/creations/from-message/{messageId}` | « Enregistrer dans mes stickers » : seulement si je suis dans cette conversation |
| PUT | `/api/mojilab/keyboard/{clientId}` | clavier WuOS : **compte n°1 seulement**, sinon « introuvable » (`GuardianOnly`) |

- **Propriété** : une création qui n'est pas à moi répond « introuvable ». On ne révèle pas qu'elle existe.
- **Validation** : tout est revérifié côté serveur (schéma, limites, palette), même si l'écran vérifie déjà.
- **Limite de débit** : au plus 60 écritures par minute et par compte, pour éviter les abus et les
  boucles d'un téléphone qui se resynchronise.

## 5. MemoChat

- **Sticker envoyé** : un nouveau type de message porte la recette figée et sa petite image de
  secours. Il passe par le chemin habituel des messages (temps réel, accusés de lecture, export),
  sans nouvelle tuyauterie.
- **Appui long sur un sticker reçu** : un menu propose « Enregistrer dans mes stickers ». Le serveur
  copie la recette dans les créations de la personne. S'enregistrer deux fois ne fait rien de plus.
- **Réactions** : un code court, comme les Cybwuji (`✦miko.bisou`). Ici c'est `◈` suivi de
  l'identifiant en base 36, ce qui tient dans les 16 caractères de la colonne. La rangée affiche les
  réactions habituelles, les 2 ou 3 stickers utilisés récemment (gardés dans le téléphone) et « ＋ ».
- **« ✎ Créer »** : ce bouton ouvre Mojilab **par-dessus** MemoChat (§ 7). La conversation reste
  intacte dessous.

## 6. Écran (`frontend/src/features/mojilab/`)

- `render/` : le moteur de la maquette, en fonctions pures (recette → image), sans React.
  MemoChat l'importe aussi : **un seul moteur** pour les deux applis.
  - Il anime à 30 images/s au maximum, seulement quand le sticker est à l'écran (IntersectionObserver),
    et pas du tout si le téléphone demande moins d'animations.
  - Sans WebGL, ou en cas d'échec du rendu, il affiche la petite image de secours et note l'échec (§ 9).
- `kaomoji/` reprend les pièces de `KaomojiDrawer` : **mêmes listes et mêmes règles**, aucune copie
  divergente. L'onglet « ✎ Créer » de MemoChat devient un lien vers Mojilab, et « ★ Les nôtres » reste lisible.
- `store/` : IndexedDB et une **file d'opérations** (`PUT`/`DELETE` avec `clientId`).
  - On peut créer hors connexion ; la file se vide au retour du réseau.
  - En cas d'échec : nouvel essai avec un délai qui grandit, sans jamais perdre la création.
  - Conflits : chaque création n'a qu'un propriétaire, donc la dernière écriture gagne.
- `export/` : le PNG et le GIF sont faits sur le téléphone, dans un worker pour ne pas figer
  l'écran. Fond transparent par défaut, sinon une couleur choisie par pastille. 512 px et une boucle
  de 2 à 3 s.

## 7. L'appli Android

- Une troisième entrée dans `frontend/capacitor.config.ts`, à côté de MemoChat et MemoCat :
  `mojilab: { appId: "com.memocat.mojilab", appName: "Mojilab", start: "/mojilab", dir: "../android/mojilab" }`.
  Elle a sa coque `android/mojilab`, son icône (la fiole) et son APK, construits par la même chaîne de publication.
- **Ouvrir par-dessus MemoChat** : MemoChat lance Mojilab par un lien `mojilab://creer?retour=memochat`
  **dans sa propre pile de tâches**. Le retour Android revient donc naturellement à la conversation,
  et la flèche « ‹ » de Mojilab fait la même chose.
- **Mojilab pas installé** : MemoChat propose de l'installer avec le mécanisme existant
  (`ApkInstallerPlugin` : notre serveur, taille et SHA-256 vérifiés).
- **WuOS** : le geste « Dans le clavier WuOS » n'existe que si le serveur dit que le compte y a droit.
  L'écran ne devine jamais : sur le compte d'Anya, rien n'apparaît.

## 8. Mises à jour faciles

- **Écrans et moteur** : mise à jour en direct depuis notre serveur (le même mécanisme que MemoChat,
  `lib/appUpdate.ts`). Pas de nouvel APK pour un changement d'écran, de matière ou d'animation.
- **APK** : seulement pour un changement natif (icône, permission, lien d'ouverture). Il est proposé
  dans l'appli et vérifié par son SHA-256.
- **Format de recette** : versionné (§ 3). Un nouveau champ est facultatif ; une nouvelle version
  majeure garde la lecture des anciennes. Les tests de rendu (§ 10) le garantissent.
- **Ajouter une matière, une animation ou un morceau** : une entrée dans une liste côté écran, plus
  l'énumération côté serveur. Un test vérifie que les deux listes sont identiques, comme pour les
  Cybwuji.

## 9. Suivi (détectable)

- **Serveur** : un journal structuré par événement (`creation.saved`, `market.deposited`,
  `market.taken`, `sticker.saved_from_message`, `recipe.rejected` avec la raison). On y met les
  identifiants et la taille, **jamais le contenu**. S'y ajoutent des compteurs pour la page de
  surveillance existante.
- **Téléphone** : un échec de rendu (WebGL absent, recette trop récente) ou de synchronisation
  (file bloquée) est remonté sans données personnelles.
- **Infos** : la version de Mojilab et celle du format de recette sont affichées, comme pour MemoChat.

## 10. Sécurité et tests

- **Sécurité** :
  - Les entrées sont validées côté serveur.
  - Seuls des nombres et des énumérations sont rendus : pas de HTML, pas d'URL externe, pas de
    SVG utilisateur, donc pas de XSS.
  - Autorisations par propriétaire, limite de débit, pas de secrets dans le code.
  - La petite image de secours est validée (PNG, taille maximale) et ré-encodée par le serveur.
- **Tests** :
  - Unitaires sur la validation des recettes et sur les droits (propriétaire, conversation, compte
    n°1 pour WuOS), avec un test de régression par bug corrigé.
  - Rendu : quelques recettes de référence dessinées et comparées à des images attendues (Playwright).
  - Parcours : créer, envoyer, enregistrer depuis MemoChat, déposer au marché, prendre.

## 11. Ordre de livraison proposé (lots indépendants)

1. Le moteur de rendu partagé et le format de recette, avec ses tests. Rien de visible encore.
2. Le serveur : créations et synchronisation (migration, API, tests).
3. L'appli Mojilab sur le web : atelier kaomoji et dessin, Mes créations, export.
4. MemoChat : sticker, appui long pour enregistrer, réactions récentes, lien « ✎ Créer ».
5. Le marché commun.
6. La coque Android, l'icône, l'APK et l'ouverture par-dessus MemoChat.
7. Le clavier WuOS (compte n°1 seulement).
