#!/usr/bin/env bash
# Le pare-feu du serveur ferme la porte aux robots que l'app a bannis (pièges, faux identifiants,
# comptes-leurres, listes noires mondiales ; 30 jours au plus) : leurs paquets n'atteignent plus rien.
# L'app écrit deploy/guard/bans.txt (une ligne « adresse fin-en-secondes ») ; ce script le recopie
# dans deux ensembles ipset (IPv4, IPv6) lus par une règle de la chaîne DOCKER-USER, celle du trafic
# vers les conteneurs (Caddy : ports 80 et 443). Jamais la chaîne INPUT : SSH n'est jamais touché.
#
#   sudo ./deploy/scripts/firewall-sync.sh             # une fois, tout de suite
#   sudo ./deploy/scripts/firewall-sync.sh installer   # puis chaque minute, tout seul (systemd)
#   sudo ./deploy/scripts/firewall-sync.sh retirer     # tout enlever (règles, ensembles, minuterie)
#
# Un fichier absent ou illisible ne change rien (les ensembles gardent leur dernier contenu) ; un
# fichier de plus de deux heures (l'app arrêtée ; elle le réécrit chaque heure) n'est plus suivi :
# la porte se rouvre.
set -euo pipefail
[ "$(id -u)" = "0" ] || { echo "À lancer en root (sudo)."; exit 1; }
# shellcheck source=deploy/scripts/common.sh
. "$(dirname "${BASH_SOURCE[0]}")/common.sh"

FILE="$ROOT/deploy/guard/bans.txt"
UNIT=memocat-firewall
MAX=200000
STALE=7200

families() { printf '4 iptables inet\n6 ip6tables inet6\n'; }

sync_bans() {
  command -v ipset >/dev/null || die "ipset manque : sudo ./deploy/scripts/firewall-sync.sh installer"
  [ -r "$FILE" ] || { warn "$FILE absent : rien de changé (l'app ne l'a pas encore écrit ?)"; return 0; }
  local now age
  now=$(date +%s)
  age=$(( now - $(stat -c %Y "$FILE") ))
  while read -r fam ipt inet; do
    local set="memocat-ban$fam" new="memocat-ban$fam-new"
    ipset create -exist "$set" hash:ip family "$inet" maxelem "$MAX"
    ipset create -exist "$new" hash:ip family "$inet" maxelem "$MAX"
    ipset flush "$new"
    if [ "$age" -le "$STALE" ]; then
      # Seulement des adresses bien formées, et pas encore arrivées à leur fin.
      if ! awk -v now="$now" -v fam="$fam" -v set="$new" '
          NF == 2 && $2 ~ /^[0-9]+$/ && $2 + 0 > now {
            if (fam == 4 && $1 ~ /^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$/) print "add " set " " $1
            if (fam == 6 && $1 ~ /:/ && $1 ~ /^[0-9a-fA-F:.]+$/) print "add " set " " $1
          }' "$FILE" | ipset restore -exist; then
        warn "IPv$fam : une ligne refusée par ipset, l'ensemble garde son contenu d'avant."
        ipset destroy "$new"
        continue
      fi
    else
      warn "$FILE a plus de deux heures (l'app est arrêtée ?) : plus aucun ban IPv$fam au pare-feu."
    fi
    ipset swap "$new" "$set"
    ipset destroy "$new"
    if "$ipt" -n -L DOCKER-USER >/dev/null 2>&1; then
      "$ipt" -C DOCKER-USER -m set --match-set "$set" src -j DROP 2>/dev/null \
        || "$ipt" -I DOCKER-USER 1 -m set --match-set "$set" src -j DROP
    fi
  done < <(families)
}

install_timer() {
  command -v ipset >/dev/null || apt-get install -y -q ipset
  cat > "/etc/systemd/system/$UNIT.service" <<UNITFILE
[Unit]
Description=MemoCat : bans des robots recopiés dans le pare-feu
After=docker.service

[Service]
Type=oneshot
ExecStart=$ROOT/deploy/scripts/firewall-sync.sh
UNITFILE
  cat > "/etc/systemd/system/$UNIT.timer" <<UNITFILE
[Unit]
Description=MemoCat : bans des robots recopiés dans le pare-feu, chaque minute

[Timer]
OnBootSec=2min
OnUnitActiveSec=1min

[Install]
WantedBy=timers.target
UNITFILE
  systemctl daemon-reload
  systemctl enable --now "$UNIT.timer"
  sync_bans
  ok "Installé : les bans sont recopiés chaque minute (systemctl status $UNIT.timer)."
}

remove_all() {
  systemctl disable --now "$UNIT.timer" 2>/dev/null || true
  rm -f "/etc/systemd/system/$UNIT.service" "/etc/systemd/system/$UNIT.timer"
  systemctl daemon-reload
  while read -r fam ipt _; do
    while "$ipt" -D DOCKER-USER -m set --match-set "memocat-ban$fam" src -j DROP 2>/dev/null; do :; done
    ipset destroy "memocat-ban$fam" 2>/dev/null || true
    ipset destroy "memocat-ban$fam-new" 2>/dev/null || true
  done < <(families)
  ok "Retiré : plus aucune règle ni minuterie MemoCat dans le pare-feu."
}

case "${1:-}" in
  "") sync_bans ;;
  installer) install_timer ;;
  retirer) remove_all ;;
  *) die "Usage : $0 [installer|retirer]" ;;
esac
