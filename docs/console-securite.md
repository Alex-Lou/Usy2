# Console de sécurité MemoCat (pour WuOS)

Contrat v1 de l'API que lit la console de sécurité de WuOS. Réservée au compte n°1 (le premier créé) : **403** pour tout autre compte.

## Accès

- Base : `https://memocat.fr`, HTTPS, JSON UTF-8. Heures en ISO-8601 UTC (`2026-12-03T19:42:10.123Z`).
- Chaque appel porte `Authorization: Bearer <jeton>`.
- Jeton : `POST /api/auth/login` `{"username","password"}` → `{"token","expiresAt","user":{…}}`, valable 24 h.
- `401` : jeton absent ou expiré, se reconnecter. `403` : pas le compte n°1, ou adresse bannie. `429` : trop d'essais.
- Erreurs : `{"timestamp","status","error","message"}`.
- Étape 3 (appareils de confiance) : le login prendra aussi `deviceKey` (32 octets aléatoires en base64url, créés une fois, gardés dans le Keystore Android) et `deviceName` (`"WuOS · Pixel 8"`). On peut les envoyer dès maintenant : ils sont ignorés jusque-là.

## 1. Vue d'ensemble

`GET /api/security/overview`

```json
{
  "state": "calm | watch | alert",
  "summary": "11 essais repoussés en 24 h · 2 adresses bannies",
  "lastEventAt": "…Z | null",
  "last24h": { "success": 3, "refused": 9, "blocked": 2 },
  "repelled30d": 47,
  "now": { "bannedIps": 2, "lockedNames": 1, "trustedDevices": null, "pendingRequests": null },
  "gates": [
    { "id": "tunnel | trap | sentinel | lock | device | password | token",
      "name": "Tunnel chiffré", "detail": "HTTPS forcé…", "status": "on | warn | off", "figure": "actif" }
  ]
}
```

- `alert` : dans l'heure, un mot de passe changé ou « tout déconnecter » sur un de nos comptes, ou un de nos comptes verrouillé. `watch` : des essais refusés ou bloqués en 24 h. `calm` sinon.
- `trustedDevices` et `pendingRequests` restent `null` jusqu'à l'étape 3 ; la porte `device` est `off`.

## 2. Journal

`GET /api/security/events?before={id}&limit={1..100, défaut 50}&severity={info|warning|critical}`

Réponse `{ "items": [Event…], "nextBefore": 1180 | null }`, du plus récent au plus ancien. La page suivante se lit avec `before=nextBefore`.

```json
{
  "id": 1234, "at": "…Z",
  "kind": "LOGIN_OK | LOGIN_FAILED | UNKNOWN_USER | LOCKED | PASSWORD_CHANGED | PASSWORD_CHANGE_FAILED | LOGOUT_ALL | IP_BANNED | TRAP",
  "severity": "info | warning | critical",
  "result": "success | refused | blocked",
  "door": "password | lock | sentinel | trap | token | device",
  "username": "sam | null", "account": "Anya | null",
  "ip": "203.0.113.7", "device": "Chrome sur Android", "userAgent": "Mozilla/5.0 …",
  "detail": "/wp-login.php | piège /wp-login.php · récidive n°2 | null"
}
```

- `username` : le nom tapé, en minuscules, même s'il n'existe pas. `account` : le prénom si c'est un de nos comptes.
- `critical` : un mot de passe changé, « tout déconnecter », ou un de nos comptes verrouillé.
- La liste des `kind` pourra s'allonger : afficher un `kind` inconnu de façon neutre (`severity` et `result` suffisent).

## 3. Adresses bannies

- `GET /api/security/bans` → `[Ban…]`, les plus récentes d'abord. On y trouve aussi les bannissements terminés, avec `active: false`, gardés 90 jours pour la récidive.
- `DELETE /api/security/bans/{ip}` → `204` (bannissement levé), `404` s'il n'était pas en cours.

```json
{ "ip": "198.51.100.66", "bannedAt": "…Z", "until": "…Z", "reason": "piège /wp-login.php",
  "failures": 1, "attempts": 3, "strikes": 1, "active": true }
```

`attempts` : les essais refusés depuis le bannissement. `strikes` : combien de fois cette adresse a été bannie (1 jour, puis 7, puis 30 ; un piège, 7 jours au moins).

## 4. Rapport par mail

`POST /api/security/report` → `{"sent": true | false}` : envoie tout de suite le rapport des 24 dernières heures à l'adresse réglée sur le serveur (`MEMOCAT_REPORT_TO`). Une fois par minute au plus : sinon `false`. `409` si aucune adresse n'est réglée. Sans ça, le rapport part chaque matin à 8 h, et les alertes (mot de passe changé, « tout déconnecter », compte verrouillé, adresse bannie, serveur redémarré) au plus une fois toutes les 10 minutes.

## 5. Temps réel

STOMP natif sur `wss://memocat.fr/ws` (sans SockJS). `CONNECT` avec l'en-tête natif `Authorization: Bearer <jeton>`, heart-beat `10000,30000`.

`SUBSCRIBE /user/queue/security`, puis messages :

- `{ "type": "event", "data": Event }`
- `{ "type": "ban", "data": Ban }`
- `{ "type": "unban", "data": { "ip": "…" } }`
- `{ "type": "stuck", "data": { "ip": "…", "at": "…Z" } }` : une adresse bannie a réessayé et s'enfonce dans les sables mouvants. Ce n'est pas écrit dans le journal, seulement compté dans `attempts`.

Seul le compte n°1 reçoit quelque chose. Après un message, relire `/overview`. En repli, rafraîchir toutes les 10 s avec le même contrat.

## 6. Où ils s'arrêtent

`GET /api/security/stops?period=1h|24h|7d` (`24h` par défaut ; `400` sinon) :

```json
{ "period": "24h", "since": "…Z", "trap": 9, "sentinel": 2, "quicksand": 14, "lock": 2, "password": 6, "inside": 5 }
```

`trap` : pièges ouverts. `sentinel` : adresses bannies. `quicksand` : essais refusés aux adresses bannies pendant la période (comptés depuis chaque bannissement). `lock` : essais sur un nom verrouillé. `password` : mauvais mots de passe ou noms inexistants. `inside` : connexions réussies.

## 7. Le labyrinthe (vue d'en haut)

Maquette animée, avec des données inventées : [`docs/labyrinthe-maquette.html`](labyrinthe-maquette.html). C'est la vue validée par Ilya, à reproduire dans WuOS, sans copier un jeu existant.

On entre par **Internet** (en haut) et on vise **💗 vos souvenirs** (en bas). Les portes, dans l'ordre, reprennent les `gates` de `/overview` : 1 tunnel chiffré, 2 pièges (deux culs-de-sac à pics, sur les côtés), 3 sentinelle (l'œil, avec la fosse des sables mouvants à côté), 4 verrou, 5 appareils (grisé tant que la porte `device` est `off`), 6 mot de passe poivré, 7 jeton, puis le cœur.

Chaque événement est un point qui part d'Internet et s'arrête ici :

| Événement | Où le point s'arrête | Marque |
|---|---|---|
| `TRAP` | dans un cul-de-sac des pièges (`detail` = le chemin ouvert) | ✖ |
| `IP_BANNED` | à la sentinelle, puis il tombe dans les sables mouvants | ⌛ |
| message temps réel `stuck` | dans les sables mouvants | ⌛ |
| `LOCKED` | contre la porte du verrou | 🔒 |
| `LOGIN_FAILED`, `UNKNOWN_USER`, `PASSWORD_CHANGE_FAILED` | il rebondit sur la porte du mot de passe | ✖ |
| `LOGIN_OK` | il atteint le cœur | 💗 |
| `PASSWORD_CHANGED`, `LOGOUT_ALL` | à la porte du jeton (une action sur un de nos comptes : « c'était vous ? ») | 🔁 |

Couleur du point : **vert** si `account` n'est pas `null` (un de nous deux) ; sinon **rouge** si `device` commence par « Robot », **orange** sinon (inconnu).

Le journal en mots simples, un modèle par `kind` (heure locale, `HH:mm`) :

- `TRAP` : « 🤖 Un robot a ouvert la fausse porte **/wp-login.php** → piégé, banni 7 jours »
- `IP_BANNED` : « 🛰️ Adresse 198.51.100.66 **bannie** : 10 échecs en 1 h → envoyée dans les sables mouvants » (la raison est dans `detail`)
- `stuck` : « 🛰️ Adresse 198.51.100.66 déjà bannie → **coincée 20 s** dans les sables mouvants »
- `UNKNOWN_USER` : « 🕵️ Quelqu'un a tenté le nom « admin » → **refusé** au mot de passe »
- `LOGIN_FAILED` : « 🔑 Mauvais mot de passe pour **{account}** → refusé »
- `LOCKED` : « 🔒 Compte « {username} » **verrouillé** : trop d'essais »
- `LOGIN_OK` : « 💚 **{account}** est entré · {device} »
- `PASSWORD_CHANGED` / `LOGOUT_ALL` : « 🔁 Mot de passe de {account} changé » / « 🔁 {account} a déconnecté tous ses appareils » → c'était vous ?

Le bandeau du haut reprend `state` et `summary` de `/overview` ; le tableau « Où ils s'arrêtent » reprend `/stops` (boutons 1 h, 24 h, 7 j). En direct : chaque message `event` ou `stuck` fait partir un point, puis relire `/overview`.

## Étape 3, à venir (peut encore bouger)

`GET /api/security/devices` · `DELETE /api/security/devices/{id}` · `GET /api/security/requests` · `POST /api/security/requests/{id}/approve` · `POST /api/security/requests/{id}/refuse`.
