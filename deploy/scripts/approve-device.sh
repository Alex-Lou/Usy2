#!/usr/bin/env bash
# Le secours quand plus aucun appareil de confiance n'est là (téléphone perdu, cassé) : valider
# depuis le serveur la demande d'un nouvel appareil (celle qui affiche un nombre après le mot de
# passe). La clé SSH du serveur fait office d'appareil de confiance.
#   ./deploy/scripts/approve-device.sh        les demandes en attente
#   ./deploy/scripts/approve-device.sh 12     valider la demande 12 (le nombre affiché est demandé)
source "$(dirname "$0")/common.sh"
db_up

if [ $# -eq 0 ]; then
  say "Demandes en attente (10 minutes chacune)"
  local_psql -P pager=off <<'SQL' </dev/null
select r.id as "n°", u.display_name as compte, r.label as appareil, r.ip as adresse,
       to_char(r.created_at at time zone 'UTC', 'HH24:MI') || ' UTC' as "demandée à"
from device_request r join app_user u on u.id = r.user_id
where r.status = 'PENDING' and r.expires_at > now()
order by r.id;
SQL
  echo "Pour en valider une : ./deploy/scripts/approve-device.sh <n°>"
  exit 0
fi

[ $# -eq 1 ] && [[ "$1" =~ ^[0-9]+$ ]] || die "Usage : ./deploy/scripts/approve-device.sh [n° de la demande]"
id="$1"
read -rp "Le nombre affiché sur le nouvel appareil : " code
[[ "$code" =~ ^[0-9]{2}$ ]] || die "Deux chiffres attendus, rien n'a changé."

# D'un bloc : la demande passe à « validée » seulement si elle attend encore et que le nombre est
# le bon ; l'appareil devient de confiance avec le secret de la demande ; le journal le note.
local_psql -v id="$id" -v code="$code" <<'SQL'
begin;
with r as (
  update device_request set status = 'APPROVED', decided_at = now()
  where id = :id and status = 'PENDING' and expires_at > now() and code = :code
  returning user_id, secret_hash, label, ip, user_agent
), trusted as (
  insert into trusted_device (user_id, secret_hash, label, created_at, last_seen_at)
  select user_id, secret_hash, label, now(), now() from r
  returning id
)
insert into login_event (at, kind, username_key, user_id, ip, user_agent, detail)
select now(), 'DEVICE_APPROVED', left(lower(trim(u.username)), 64), r.user_id, r.ip, r.user_agent,
       left(r.label || ', validé par la commande du serveur', 120)
from r join app_user u on u.id = r.user_id;
commit;
SQL

approved=$(local_psql -tA -v id="$id" -c "select count(*) from device_request where id = :id and status = 'APPROVED'" </dev/null)
if [ "$approved" = "1" ]; then
  ok "Demande $id validée : le nouvel appareil entre tout seul dans quelques secondes."
else
  die "Rien n'a changé : demande expirée, déjà décidée, ou mauvais nombre. Recommence la connexion sur le nouvel appareil."
fi
