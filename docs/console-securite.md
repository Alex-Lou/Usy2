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

Seul le compte n°1 reçoit quelque chose. Après un message, relire `/overview`. En repli, rafraîchir toutes les 10 s avec le même contrat.

## Étape 3, à venir (peut encore bouger)

`GET /api/security/devices` · `DELETE /api/security/devices/{id}` · `GET /api/security/requests` · `POST /api/security/requests/{id}/approve` · `POST /api/security/requests/{id}/refuse`.
