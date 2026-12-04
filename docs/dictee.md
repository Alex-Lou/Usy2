# La dictée (clavier WuOS)

La voix devient texte sur memocat.fr (Whisper d'OpenAI, modèle « small »), jamais chez un service extérieur.

## `POST /api/dictee?langue=fr`

- **En-têtes** :
  - `Authorization: Bearer <jeton>` : le même jeton que `/api/auth/login`, pour n'importe quel compte ;
  - `Content-Type: audio/ogg` (Opus) ou `audio/mp4` (AAC). Un paramètre comme `; codecs=opus` est accepté. Le type annoncé doit être le vrai : un MP4 envoyé en `audio/ogg` est refusé (415).
- **Corps** : le son brut, 2 Mo au plus. Le service vérifie aussi qu'il dure une minute au plus.
- **`langue`** : deux lettres, `fr` par défaut.

## Réponses

| Code | Sens |
|---|---|
| **200** | `{"texte": "Bonjour, je serai là à huit heures."}` (vide si rien n'a été entendu) |
| **400** | aucun son, ou langue mal écrite ou inconnue de Whisper |
| **401** | jeton absent, invalide ou expiré |
| **413** | plus de 2 Mo ou plus d'une minute |
| **415** | autre format, ou son illisible |
| **429** | plus de 30 dictées dans la minute pour ce compte |
| **503** | serveur occupé : une dictée à la fois, trois en attente au plus (30 s chacune), ou dictée coupée. Le clavier affiche « serveur occupé, réessaie ». |

Les erreurs ont la forme `{"timestamp", "status", "error", "message"}`. `message` est en français et peut être affiché tel quel.

## Temps

Mesure faite sur une phrase de 5 s, dans l'image du serveur limitée à deux processeurs :
- environ 3 s de calcul ;
- environ 3 s de plus pour la première dictée après une pause, le temps de charger le modèle ;
- le modèle est libéré après 15 minutes sans dictée.

Le serveur écrit la taille et le temps de chaque dictée dans son journal (`Dictée : N Ko en M ms`), jamais le son ni le texte.
