#!/usr/bin/env bash
# Met le serveur à jour avec la dernière version de main : récupère le code, reconstruit l'app,
# la relance (la base et les sauvegardes ne bougent pas). Lancé à la main ou par GitHub Actions.
#   ./deploy/scripts/deploy.sh
source "$(dirname "$0")/common.sh"
need_env
# Santé avant de remplacer l'app (seulement des chiffres : ce journal est public) : la mémoire de la
# machine, celle de chaque service, et combien de fois l'app a redémarré seule depuis le dernier
# déploiement (OOM : tuée faute de mémoire). Jamais bloquant.
say "Santé avant déploiement"
free -m | awk 'NR<=3' || true
docker stats --no-stream --format '{{.Name}} {{.MemUsage}}' 2>/dev/null || true
app_id=$(compose ps -q app 2>/dev/null || true)
[ -n "$app_id" ] && docker inspect "$app_id" --format 'app : redémarrages seuls {{.RestartCount}} · tuée faute de mémoire {{.State.OOMKilled}} · en marche depuis {{.State.StartedAt}}' 2>/dev/null || true
say "Récupération du code"
git pull --ff-only
say "Construction de l'app et de la dictée (quelques minutes ; la première fois, le modèle de dictée se télécharge)"
compose build app dictee
say "Redémarrage"
compose up -d
# Caddy n'a pas le Caddyfile du dépôt (il vient de changer) : il redémarre pour le prendre (une
# seconde ; monté en fichier seul, Caddy garde l'ancien tant qu'il ne redémarre pas).
if ! compose exec -T caddy cat /etc/caddy/Caddyfile 2>/dev/null | cmp -s - deploy/Caddyfile; then
  say "Nouveau Caddyfile : redémarrage de Caddy"
  compose restart caddy
fi
docker image prune -f >/dev/null
# Le cache de construction grossit à chaque déploiement (12 Go en une journée) : ce qui n'a pas
# servi depuis 3 jours part. Jamais bloquant : au pire, le déploiement suivant retélécharge.
docker builder prune -f --filter until=72h >/dev/null || true
for _ in $(seq 1 60); do
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 "https://$DOMAIN/" || true)
  if [ "$code" = "200" ]; then ok "En ligne : https://$DOMAIN ($(git log -1 --format='%h %s'))"; exit 0; fi
  sleep 5
done
die "L'app ne répond pas après 5 minutes : docker compose -f deploy/docker-compose.yml logs --tail=100 app"
