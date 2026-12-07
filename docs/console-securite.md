# Console de sécurité MemoCat (pour WuOS)

Contrat v1 de l'API que lit la console de sécurité de WuOS. Réservée au compte n°1 (le premier créé) : **403** pour tout autre compte.

## Accès

- Base : `https://memocat.fr`, HTTPS, JSON UTF-8. Heures en ISO-8601 UTC (`2026-12-03T19:42:10.123Z`).
- Chaque appel porte `Authorization: Bearer <jeton>`.
- Jeton : `POST /api/auth/login` `{"username","password","deviceKey","deviceName"}`, valable 24 h.
  - `deviceKey` : 32 octets aléatoires en base64url (43 caractères), créés une fois, gardés dans le Keystore Android. `deviceName` : `"WuOS · Pixel 8"` (60 caractères au plus).
  - **200** `{"token","expiresAt","user":{…},"device":null}` : cet appareil est de confiance. Pour Anya, le bon mot de passe suffit aussi sur un appareil nouveau (et même arrêtée à la porte) : 200 tout de suite, l'appareil devient de confiance, et `device` donne sa clé à garder (à renvoyer en `deviceKey` la prochaine fois). Seule exception : après 5 erreurs ou plus, c'est le 202 ci-dessous. Pour le compte d'Ilya, un appareil nouveau répond toujours 202.
  - **202** `{"pending":true,"code":null,"expiresAt":"…Z","secret":"…","approver":"Cybwu"}` : appareil inconnu, même avec le bon mot de passe. Plus de nombre à toucher : afficher « Cybwu est prévenu » et le compte à rebours ; `code` n'est donné (10 à 99) que si elle s'est trompée 5 fois ou plus : l'afficher, à donner à Cybwu s'il veut vérifier. Puis toutes les 3 s `POST /api/auth/device-requests/wait` `{"secret"}` → `{"status":"waiting|approved|refused|expired","login":{"token",…}|null}`. À `approved`, `login` donne le jeton (une seule fois) et l'appareil est de confiance pour de bon : les prochains logins avec la même `deviceKey` répondent 200. La demande expire au bout de 10 minutes.
  - La toute première fois, Ilya valide depuis MemoCat ou MemoChat sur son téléphone, d'un simple « Laisser entrer ». En secours, sur le serveur : `./deploy/scripts/approve-device.sh`.
- `401` : jeton absent ou expiré, ou appareil retiré, se reconnecter. `403` : pas le compte n°1, ou adresse bannie. `429` : trop d'essais (avec `"challenge":"questions"` sur un appareil inconnu : c'est le piège des fausses questions des apps, l'afficher simplement comme « trop d'essais »).
- Erreurs : `{"timestamp","status","error","message"}`.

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
- `trustedDevices` : les appareils de confiance des deux comptes. `pendingRequests` : les demandes en attente. La porte `device` est `on`, ou `warn` quand une demande attend.

## 2. Journal

`GET /api/security/events?before={id}&limit={1..100, défaut 50}&severity={info|warning|critical}`

Réponse `{ "items": [Event…], "nextBefore": 1180 | null }`, du plus récent au plus ancien. La page suivante se lit avec `before=nextBefore`.

```json
{
  "id": 1234, "at": "…Z",
  "kind": "LOGIN_OK | LOGIN_FAILED | UNKNOWN_USER | LOCKED | PASSWORD_CHANGED | PASSWORD_CHANGE_FAILED | LOGOUT_ALL | IP_BANNED | TRAP | DEVICE_PENDING | DEVICE_APPROVED | DEVICE_REFUSED | DEVICE_REMOVED | DEVICE_ADOPTED | HONEYTOKEN | LOGIN_HELD | HELP_ASKED",
  "severity": "info | warning | critical",
  "result": "success | refused | blocked",
  "door": "password | lock | sentinel | trap | token | device",
  "username": "sam | null", "account": "Anya | null",
  "ip": "203.0.113.7", "device": "Chrome sur Android", "userAgent": "Mozilla/5.0 …",
  "location": "Paris, France | null", "unusual": false,
  "detail": "/wp-login.php | piège /wp-login.php · récidive n°2 | null"
}
```

- `username` : le nom tapé, en minuscules, même s'il n'existe pas. `account` : le prénom si c'est un de nos comptes.
- `location` : où est l'`ip`, « Ville, Pays » (le pays en français, la ville telle que DB-IP la nomme), ou seulement « Pays », ou `null` si inconnu (adresse privée, pas dans le fichier, fichier absent). Pour tous les événements, robots compris. Calculé sur le serveur avec le fichier gratuit **DB-IP Lite** (mis à jour à chaque déploiement) : les adresses ne partent chez personne. **Crédit obligatoire** (licence CC BY 4.0) là où les lieux s'affichent : « IP Geolocation by DB-IP » avec un lien vers https://db-ip.com.
- `unusual` : `true` quand un de nos comptes entre (`LOGIN_OK`), ou donne le bon mot de passe depuis un appareil inconnu (`DEVICE_PENDING`), depuis un **pays** jamais vu pour lui dans ses connexions réussies des 90 jours d'avant. Jamais pour sa toute première connexion connue, ni quand le lieu est inconnu. Toujours `false` pour les autres événements. C'est le « ⚠️ lieu inhabituel, c'était bien toi ? ». Le pays seulement, pas la ville : en 4G/5G, la ville d'une adresse est souvent fausse.
- `location` et `unusual` sont venus après la v1 : un client plus ancien les ignore.
- `critical` : un mot de passe changé, « tout déconnecter », un de nos comptes verrouillé, ou un appareil (demande avec le bon mot de passe, validé, refusé, retiré).
- Appareils (`door: "device"`) : `DEVICE_PENDING` un appareil inconnu a donné le bon mot de passe (`detail` = son nom) ; `DEVICE_APPROVED` validé (`detail` = « nom, validé par Ilya ») ; `DEVICE_REFUSED` refusé (`detail` = « « ce n'est pas moi » (…) » : « Refuser », l'adresse est alors bannie 7 jours ; « mauvais nombre touché par … » seulement dans l'historique d'avant) ; `DEVICE_REMOVED` retiré de « Mes appareils » ; `DEVICE_ADOPTED` un appareil déjà connecté avant les appareils de confiance, devenu de confiance (info).
- `HONEYTOKEN` (`door: "trap"`, `result: "blocked"`) : un **faux identifiant** a été utilisé. Les fausses portes `/.env`, `/config.php`, `/.aws/credentials` montrent aux robots de faux fichiers avec de faux mots de passe et de fausses clés AWS, que personne d'autre ne voit jamais : qui s'en sert les a lus dans un piège. `detail` = où : « connexion » ou « en-tête Authorization ». Il est suivi d'un `IP_BANNED` « faux identifiant (…) » : **banni 1 an** d'emblée.
- `LOGIN_HELD` (`door: "sentinel"`, `result: "blocked"`, `severity: "warning"`) : **un de nos comptes** a voulu se connecter, et la porte d'entrée l'a arrêté **avant le mot de passe**. `detail` dit pourquoi : « adresse bannie » (un robot a fait bannir l'adresse qu'il partage), « liste noire mondiale », ou « trop d'appels sans connexion (60 par minute) ». `username` : le nom tapé. Seulement pour un nom qui s'est déjà connecté (les robots ne sont que comptés, comme avant). Nos appareils de confiance passent toujours : c'est un appareil inconnu, ou une appli qui a perdu sa clé. Pour le débloquer : lever le bannissement (§3), ou changer de réseau.
- `HELP_ASKED` (`door: "device"`) : **Anya est coincée et Ilya est sollicité** pour la laisser entrer (§8). `detail` = « {raison} · {appareil} » : « adresse bannie », « liste noire mondiale », « trop d'appels sans connexion » (son mot de passe est bon), « compte verrouillé » (le bon mot de passe depuis un de ses appareils), « mot de passe refusé 2 fois » (depuis un de ses appareils). Suivi de `DEVICE_APPROVED` (« entrée accordée par Ilya ») ou `DEVICE_REFUSED`.
- `TRAP` porte aussi, dans `detail`, les réponses tapées dans les fausses questions : « « 42 » à « Combien de marches… » ». **Ce texte vient d'un inconnu : l'afficher comme du texte, jamais comme du HTML.**
- La liste des `kind` pourra s'allonger : afficher un `kind` inconnu de façon neutre (`severity` et `result` suffisent).

## 3. Adresses bannies

- `GET /api/security/bans` → `[Ban…]`, les plus récentes d'abord. On y trouve aussi les bannissements terminés, avec `active: false`, gardés 90 jours pour la récidive.
- `DELETE /api/security/bans/{ip}` → `204` (bannissement levé), `404` s'il n'était pas en cours.

```json
{ "ip": "198.51.100.66", "bannedAt": "…Z", "until": "…Z", "reason": "piège /wp-login.php",
  "failures": 1, "attempts": 3, "strikes": 1, "active": true, "reportedAt": "…Z | null" }
```

`attempts` : les essais refusés depuis le bannissement (y compris les pages du labyrinthe parcourues). `strikes` : combien de fois cette adresse a été bannie (7 jours, puis 30, puis 1 an ; un faux identifiant, 1 an d'emblée). `reportedAt` : quand elle a été signalée à AbuseIPDB (pièges, faux identifiants, comptes-leurres, échecs en série ; une fois par jour au plus), `null` si jamais.

Nos appareils passent toujours, même depuis une adresse bannie (une adresse de téléphone partagée avec un robot) : avec leur jeton de connexion, ou à la connexion avec leur clé d'appareil de confiance.

## 4. Rapports

### Le lire (Memo Dash)

`GET /api/security/report?period=24h|7d` (`24h` par défaut, `400` sinon) : le rapport, **avec les mêmes mots que le mail du matin**, sur 24 h ou sur 7 jours.

```json
{
  "period": "7d", "since": "…Z",
  "title": "🛡️ MemoCat · rapport des 7 derniers jours : vigilance",
  "state": "calm | watch | alert", "summary": "11 essais repoussés en 24 h · 2 adresses bannies",
  "figures": "7 j : 9 entrées · 40 refusés · 12 bloqués · 2 adresses bannies",
  "counts": [
    { "label": "Réussies", "value": 9, "tone": "ok" },
    { "label": "Refusées", "value": 40, "tone": "refused" },
    { "label": "Bloquées", "value": 12, "tone": "blocked" }
  ],
  "sections": [
    { "title": "🔑 Qui est entré", "lines": ["1 déc. 08:00 · Anya · MemoChat · Android · 81.2.69.160 · 📍 Paris, France"] },
    { "title": "🌀 Repoussé", "lines": ["198.51.100.66 · 3 essais · Robot (curl) · noms : admin · dernier le 2 déc. 08:00"] }
  ],
  "footer": "Envoyé par ton serveur, sans intermédiaire. … Lieux : IP Geolocation by DB-IP (https://db-ip.com)."
}
```

- `state` et `summary` : l'état d'**en ce moment** (comme `/overview`). `figures` : les comptes de la période, en une phrase.
- `counts` : les mêmes comptes en nombres, toujours ces trois-là et dans cet ordre, pour les colorer selon `tone` : `ok` (vert), `refused` (ambre), `blocked` (rouge). Un `tone` inconnu s'affiche de façon neutre.
- `sections`, dans l'ordre : « 🔑 Qui est entré », « ⚠️ Changements sur vos comptes » (seulement s'il y en a), « 🌀 Repoussé » (une ligne par adresse), « 🚫 Adresses bannies en ce moment », « 🧱 Les portes ». Une section vide a une ligne : « Personne. », « Rien. » ou « Aucune. ».
- Les heures sont celles du couple : « HH:mm » sur 24 h, « d MMM HH:mm » sur 7 jours.
- « Qui est entré » : `· 📍 {location}` quand le lieu est connu, puis `· ⚠️ pays inhabituel` quand `unusual`.
- Les lignes sont du texte : noms tapés et chemins viennent d'inconnus. **Les afficher comme du texte, jamais comme du HTML.**
- Au plus les 500 derniers événements de la période sont lus (une tempête de robots peut en faire plus).

### Par mail

`POST /api/security/report` → `{"sent": true | false}` : envoie tout de suite le rapport des 24 dernières heures à l'adresse réglée sur le serveur (`MEMOCAT_REPORT_TO`). Une fois par minute au plus : sinon `false`. `409` si aucune adresse n'est réglée. Sans ça, le rapport part chaque matin à 8 h, et les alertes (mot de passe changé, « tout déconnecter », compte verrouillé, adresse bannie, appareil inconnu avec le bon mot de passe, appareil validé, refusé ou retiré, serveur redémarré) au plus une fois toutes les 10 minutes.

## 5. Temps réel

STOMP natif sur `wss://memocat.fr/ws` (sans SockJS). `CONNECT` avec l'en-tête natif `Authorization: Bearer <jeton>`, heart-beat `10000,30000`.

`SUBSCRIBE /user/queue/security`, puis messages :

- `{ "type": "event", "data": Event }`
- `{ "type": "ban", "data": Ban }`
- `{ "type": "unban", "data": { "ip": "…" } }`
- `{ "type": "stuck", "data": { "ip": "…", "at": "…Z" } }` : une adresse bannie a réessayé et s'enfonce dans les sables mouvants. Ce n'est pas écrit dans le journal, seulement compté dans `attempts`.

Seul le compte n°1 reçoit quelque chose. Après un message, relire `/overview`. En repli, rafraîchir toutes les 10 s avec le même contrat.

`SUBSCRIBE /user/queue/devices` : `{ "type": "changed" }` quand une demande d'appareil arrive ou est décidée (sur les deux comptes, envoyé au n°1 seulement) : relire `GET /api/devices` (§ 8).

## 6. Où ils s'arrêtent

`GET /api/security/stops?period=1h|24h|7d` (`24h` par défaut ; `400` sinon) :

```json
{ "period": "24h", "since": "…Z", "trap": 9, "sentinel": 2, "quicksand": 14, "lock": 2, "password": 6, "inside": 5,
  "maze": 120, "drip": 3400, "honeytoken": 1 }
```

`trap` : pièges ouverts. `sentinel` : adresses bannies. `quicksand` : essais refusés aux adresses bannies pendant la période (comptés depuis chaque bannissement). `lock` : essais sur un nom verrouillé. `password` : mauvais mots de passe ou noms inexistants. `inside` : connexions réussies.

Ce que les pièges leur ont coûté : `maze` : fausses pages (et faux fichiers) servies dans le **labyrinthe sans fin** (chaque fausse porte mène à une page dont tous les liens sont d'autres fausses portes) ; `drip` : secondes passées à attendre dans les **sables mouvants** (la réponse arrive goutte à goutte, jusqu'à 3 min, 48 robots à la fois au plus) ; ces deux-là sont comptés en mémoire, remis à zéro au redémarrage du serveur. `honeytoken` : faux identifiants utilisés.

## 7. Le labyrinthe (vue d'en haut)

Maquette animée, avec des données inventées : [`docs/labyrinthe-maquette.html`](labyrinthe-maquette.html). C'est la vue validée par Ilya, à reproduire dans WuOS, sans copier un jeu existant.

On entre par **Internet** (en haut) et on vise **💗 vos souvenirs** (en bas). Les portes, dans l'ordre, reprennent les `gates` de `/overview` : 1 tunnel chiffré, 2 pièges (deux culs-de-sac à pics, sur les côtés), 3 sentinelle (l'œil, avec la fosse des sables mouvants à côté), 4 verrou, 5 appareils (grisé tant que la porte `device` est `off`), 6 mot de passe poivré, 7 jeton, puis le cœur.

Chaque événement est un point qui part d'Internet et s'arrête ici :

| Événement | Où le point s'arrête | Marque |
|---|---|---|
| `TRAP` | dans un cul-de-sac des pièges (`detail` = le chemin ouvert) | ✖ |
| `HONEYTOKEN` | dans un cul-de-sac des pièges (il a mordu à l'appât) | 🪤 |
| `IP_BANNED` | à la sentinelle, puis il tombe dans les sables mouvants | ⌛ |
| message temps réel `stuck` | dans les sables mouvants | ⌛ |
| `LOCKED` | contre la porte du verrou | 🔒 |
| `LOGIN_HELD` | à la sentinelle, avant le mot de passe (un de nous, retenu à l'entrée) | 🚧 |
| `LOGIN_FAILED`, `UNKNOWN_USER`, `PASSWORD_CHANGE_FAILED` | il rebondit sur la porte du mot de passe | ✖ |
| `LOGIN_OK` | il atteint le cœur | 💗 |
| `PASSWORD_CHANGED`, `LOGOUT_ALL` | à la porte du jeton (une action sur un de nos comptes : « c'était vous ? ») | 🔁 |
| `DEVICE_PENDING` | il attend devant la porte des appareils (le bon mot de passe, mais un appareil inconnu) | ⏳ |
| `DEVICE_REFUSED` | il rebondit sur la porte des appareils | ✖ |
| `DEVICE_APPROVED`, `DEVICE_ADOPTED` | il passe la porte des appareils (et la suite) | 💗 |
| `DEVICE_REMOVED` | à la porte des appareils (une action sur un de nos comptes : « c'était vous ? ») | 🔁 |

Couleur du point : **vert** si `account` n'est pas `null` (un de nous deux) ; sinon **rouge** si `device` commence par « Robot », **orange** sinon (inconnu).

Le journal en mots simples, un modèle par `kind` (heure locale, `HH:mm`) :

- `TRAP` : « 🤖 Un robot a ouvert la fausse porte **/wp-login.php** → piégé, banni 7 jours, perdu dans le labyrinthe »
- `HONEYTOKEN` : « 🪤 Un robot a utilisé un **faux identifiant** ({detail}) → banni 1 an »
- `IP_BANNED` : « 🛰️ Adresse 198.51.100.66 **bannie** : 10 échecs en 1 h → envoyée dans les sables mouvants » (la raison est dans `detail`)
- `stuck` : « 🛰️ Adresse 198.51.100.66 déjà bannie → **coincée** dans les sables mouvants (jusqu'à 3 min) »
- `UNKNOWN_USER` : « 🕵️ Quelqu'un a tenté le nom « admin » → **refusé** au mot de passe »
- `LOGIN_FAILED` : « 🔑 Mauvais mot de passe pour **{account}** → refusé »
- `LOCKED` : « 🔒 Compte « {username} » **verrouillé** : trop d'essais »
- `LOGIN_HELD` : « 🚧 **{account}** retenu à l'entrée ({detail}), avant le mot de passe → si c'est vous, levez le bannissement ou changez de réseau »
- `LOGIN_OK` : « 💚 **{account}** est entré · {device} », puis « · 📍 {location} » quand le lieu est connu, et « · ⚠️ lieu inhabituel » quand `unusual` est `true` (c'était bien toi ?)
- `PASSWORD_CHANGED` / `LOGOUT_ALL` : « 🔁 Mot de passe de {account} changé » / « 🔁 {account} a déconnecté tous ses appareils » → c'était vous ?
- `DEVICE_PENDING` : « 📱 Un appareil inconnu ({detail}) a donné le **bon mot de passe** de {account} → il attend un oui »
- `DEVICE_APPROVED` : « ✅ Nouvel appareil de confiance pour {account} : {detail} »
- `DEVICE_REFUSED` : « ⛔ Appareil **refusé** pour {account} ({detail}) → changez le mot de passe »
- `DEVICE_REMOVED` / `DEVICE_ADOPTED` : « 🗑️ {account} a retiré « {detail} » » / « 📱 {detail} de {account} devient de confiance »

Le bandeau du haut reprend `state` et `summary` de `/overview` ; le tableau « Où ils s'arrêtent » reprend `/stops` (boutons 1 h, 24 h, 7 j). En direct : chaque message `event` ou `stuck` fait partir un point, puis relire `/overview`.

## 8. Appareils de confiance

Les mêmes routes que les apps (pas de `/api/security/…` à part). **Ilya seul gère les appareils, pour les deux comptes** : il voit et valide aussi ceux d'Anya ; le compte d'Anya reçoit des listes vides (`"manager": false`) et `403` sur le reste.

- `GET /api/devices` → `{"manager": true, "devices":[Device…],"requests":[Request…]}`
  - Device : `{ "id": 4, "account": "Ilya", "mine": true, "label": "MemoChat · Android", "createdAt": "…Z", "lastSeenAt": "…Z", "current": true }` (les appareils des deux comptes, ceux d'Ilya d'abord ; `current` : celui qui appelle).
  - Request : `{ "id": 12, "account": "Anya", "mine": false, "label": "Chrome sur Windows", "ip": "81.40.3.9", "createdAt": "…Z", "expiresAt": "…Z", "choices": [], "reason": null, "needsCode": false, "passwordOk": true, "location": "Séville, Espagne", "newDevice": true, "check": null }` (les demandes en attente).
  - `reason` : `null` pour un nouvel appareil ; sinon **Anya est coincée** et demande à entrer : « adresse bannie », « liste noire mondiale », « trop d'appels sans connexion », « compte verrouillé », « mot de passe refusé 2 fois »… `newDevice` : `true` si l'appareil n'est pas encore à ce compte. `check` : le nombre affiché sur son écran, seulement si elle s'est trompée 5 fois ou plus (à lui demander pour vérifier, jamais à choisir), sinon `null`. Plus de nombre à toucher : `choices` est toujours vide et `needsCode` toujours `false` (gardés pour les anciens écrans), un oui suffit toujours. `passwordOk` : le mot de passe tapé était le bon (`false` seulement pour « mot de passe refusé… »). `location` : le lieu de l'adresse, ou `null`.
- `POST /api/devices/requests/{id}/approve` `{}` → `{"result":"approved"}` : « Laisser entrer », à tout moment, sans nombre (un `code` envoyé est ignoré). Pour Anya coincée (`reason`), lève aussi le bannissement de son adresse s'il y en avait un.
- `POST /api/devices/requests/{id}/refuse` → `204` : « Ce n'est pas moi », l'adresse est bannie 7 jours.
- `DELETE /api/devices/{id}` → `204` : l'appareil (d'Ilya ou d'Anya) est déconnecté tout de suite, ses notifications s'arrêtent, il devra être validé à nouveau.
- `400` « Cette demande n'attend plus. » : déjà décidée ou expirée. `403` : pas le compte n°1. `404` : demande ou appareil inconnu.
- Au login, la réponse `202` porte `"approver": "Cybwu"` quand c'est le compte d'Anya (« Cybwu doit valider » : jamais le vrai prénom, celui qui essaie n'est peut-être pas Anya), `null` pour celui d'Ilya.

## Lenteurs de l'appli

`GET /api/security/lags?days={1..14, défaut 7}`

Les gels de l'appli de plus de 200 ms sur nos téléphones, envoyés par l'appli toutes les 5 minutes. Gardés 14 jours, au plus 300 par compte et par jour. Seulement quand, l'écran (son chemin, les numéros remplacés par `:id`) et combien de temps.

```json
{
  "days": 7,
  "screens": [
    { "account": "Anya", "app": "memochat | memocat | mojilab | web", "screen": "/messages/:id",
      "count": 42, "longestMs": 1800, "averageMs": 450 }
  ],
  "latest": [
    { "at": "…Z", "account": "Anya", "app": "memochat", "screen": "/messages/:id", "ms": 620, "lite": true }
  ]
}
```

- `screens` : par compte, appli et écran, ceux qui font perdre le plus de temps en premier (nombre × moyenne), 50 au plus.
- `latest` : les 100 plus récents. `lite` : le téléphone était en économie de batterie.
