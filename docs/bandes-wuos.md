# Bandes WuOS : MemoChat → WuOS (contrat v1)

Quand le téléphone est sur WuOS, ce sont les **bandes de WuOS** (ses pattes, ses couleurs) qui montrent les appels et les messages de MemoChat, et non plus les bandeaux d'Android. La notification Android de MemoChat reste, **sans bandeau**, rangée dans le volet, en secours.

Règle d'or : **un appel n'est jamais perdu.** Si WuOS ne dit pas « je l'ai montrée » dans les 1,5 s, MemoChat montre sa notification Android comme avant.

## 1. Qui parle à qui

- **MemoChat** (`com.memocat.messenger`) envoie une **diffusion explicite** :
  - action `app.wuos.action.BAND` ;
  - paquet `app.wuos`.
- **WuOS** déclare un récepteur **exporté** pour cette action, dans son manifeste (pas seulement dans le code) : il est ainsi réveillé même si son processus dort.
- **MemoChat n'envoie qu'au vrai WuOS** : paquet `app.wuos` signé avec le certificat de WuOS (`WuosPlugin.WUOS_CERT`, comme pour le coffre).
- **WuOS n'écoute que le vrai MemoChat** :
  - la diffusion porte toujours un `PendingIntent` `ack` créé par MemoChat ;
  - WuOS vérifie `ack.getCreatorPackage()` = `com.memocat.messenger`, puis la signature de ce paquet, comme pour le coffre (`docs/famille.md` §3 côté WuOS) ;
  - si l'une des deux vérifications échoue : il ignore la diffusion, sans rien répondre.
- MemoChat n'envoie rien quand :
  - l'écran est verrouillé : un lanceur ne peut pas dessiner sur l'écran de verrouillage, et l'appel garde son plein écran Android ;
  - WuOS n'a pas de récepteur pour cette action (un WuOS plus ancien) ;
  - MemoChat est à l'écran : le message arrive dans l'app ; l'appel est déjà sur son écran d'appel, donc pas de bande par-dessus.

## 2. Les extras

| Extra | Type | Quand | Sens |
|---|---|---|---|
| `version` | int | toujours | `1` |
| `kind` | String | toujours | `message` · `call-ringing` · `call-ongoing` · `dismiss` |
| `id` | String | toujours | La bande. Une nouvelle annonce avec le même `id` **remplace** l'ancienne. `dismiss` la retire. |
| `app` | String | toujours | `memochat` |
| `at` | long | toujours | Heure de l'annonce (ms depuis 1970). |
| `title` | String | sauf `dismiss` | Qui (« Anya »). |
| `text` | String | sauf `dismiss` | La ligne : l'aperçu du message, ou « Appel vocal entrant… », ou « Appel vidéo en cours »… |
| `video` | boolean | appels | Appel vidéo. |
| `since` | long | `call-ongoing` | Début de l'appel (ms) pour le chrono ; `0` tant que ça se connecte. |
| `open` | PendingIntent | sauf `dismiss` | Toucher la bande : ouvre MemoChat au bon endroit. |
| `answer`, `decline` | PendingIntent | `call-ringing` | Répondre, refuser. |
| `hangUp` | PendingIntent | `call-ongoing` | Raccrocher. |
| `ack` | PendingIntent | sauf `dismiss` | À envoyer (`ack.send()`) **une fois la bande à l'écran**. Il prouve aussi l'expéditeur. |

Les `id` :
- `ring:<appel>` pour la sonnerie ;
- `call:<appel>` pour l'appel en cours ;
- l'étiquette de la notification pour les messages : une bande par conversation, remplacée au message suivant.

## 3. Ce que fait WuOS

- **Montrer la bande** par-dessus les autres applis, avec ses pattes et ses couleurs, **puis** envoyer `ack`.
  - S'il ne peut pas la montrer (pas d'autorisation « par-dessus les autres applis », écran verrouillé…) : **ne pas** envoyer `ack`. MemoChat reprend la main avec Android.
- `message` : bande quelques secondes, puis, si WuOS a une liste à lui, rangée dedans.
- `call-ringing` : bande jusqu'à `dismiss`, avec Répondre et Refuser. Par sécurité, elle expire seule après 60 s si `dismiss` n'arrive pas.
  - La sonnerie reste celle de MemoChat (la notification Android du canal « Appels (avec WuOS) » sonne sans bandeau). WuOS ne sonne pas en plus.
- `call-ongoing` : bande avec le chrono depuis `since` et Raccrocher, jusqu'à `dismiss`. Elle peut se réduire en pastille.
- **Le son des messages** reste celui du téléphone (canal « Messages (avec WuOS) », sans bandeau). WuOS ne joue pas de son en plus.
- **Jamais** :
  - écrire `title` ni `text` dans un journal ;
  - les envoyer hors du téléphone ;
  - les garder après le `dismiss`, sauf dans sa liste de notifications.

## 4. Ce que fait MemoChat

- **Messages** (versions qui le déclarent au serveur : `nativeMessages`) :
  - le serveur envoie les messages en **données** et non plus en notification que montre Android ;
  - MemoChat annonce la bande à WuOS et attend `ack` 1,5 s au plus ;
  - avec `ack` : notification posée dans « Messages (avec WuOS) » (son, pas de bandeau) ;
  - sans `ack` : dans « Messages et activité », comme avant.
- **Sonnerie** : même principe.
  - Avec `ack` : notification dans « Appels (avec WuOS) » : la sonnerie, sans plein écran ni bandeau.
  - Sans `ack` : plein écran et bandeau comme avant.
- **Appel en cours** : la notification d'Android reste comme avant (obligatoire pour un appel).
  - MemoChat annonce en plus `call-ongoing` quand on quitte l'app pendant l'appel, puis à chaque changement de phase.
  - Il envoie `dismiss` quand on revient dans l'app, et à la fin de l'appel.
- **Conversation lue** : quand MemoChat efface les notifications d'une conversation, il envoie aussi `dismiss` pour leurs bandes.
- **Sans WuOS, ou avec un WuOS qui ne répond pas** : exactement comme avant.

## 5. Limites connues

- **Écran verrouillé** : c'est Android qui montre (plein écran d'appel, notifications). WuOS n'y dessine pas.
- **La pastille système d'appel** d'Android, en haut de l'écran, peut rester pendant un appel en cours : elle dépend du système (HyperOS), pas de MemoChat.
- **Autorisation à donner une fois** : « Afficher par-dessus les autres applis » pour WuOS, dans les réglages du téléphone (Xiaomi : Autorisations › Autres autorisations).
