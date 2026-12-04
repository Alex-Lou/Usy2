#!/usr/bin/env bash
# Dépose un APK sur apps.<domaine> (deploy/Caddyfile), par l'utilisateur deploy-apps du VPS, que
# rrsync enferme dans /srv/apps (deploy/README.md, « Les mises à jour des applis ») :
#   1. l'APK (son dossier est créé la première fois) ;
#   2. puis latest.json : un téléphone ne voit jamais une version dont le fichier n'est pas arrivé ;
#   3. puis le ménage : seulement les 3 derniers APK (un échec ici ne fait qu'avertir).
# Usage : apps-deposit.sh <fichier.apk> <dossier> <build>
# APPS_REMOTE : deploy-apps@<domaine> ; APPS_SSH : la commande ssh (sa clé, l'empreinte du serveur).
set -euo pipefail

apk=$1 dir=$2 build=$3
name=$(basename "$apk")
[[ "$dir" =~ ^[a-z0-9]+$ ]] || { echo "::error::Dossier invalide : $dir"; exit 1; }
[[ "$build" =~ ^[0-9]+$ ]] || { echo "::error::Build invalide : $build"; exit 1; }
[[ "$name" =~ ^[A-Za-z0-9._-]+\.apk$ && "$name" != *..* ]] || { echo "::error::Nom d'APK invalide : $name"; exit 1; }
remote=${APPS_REMOTE:?APPS_REMOTE manque} ssh=${APPS_SSH:?APPS_SSH manque}

out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
mkdir -p "$out/files/$dir" "$out/empty"
cp "$apk" "$out/files/$dir/$name"

# 1. L'APK.
rsync -rt -e "$ssh" "$out/files/" "$remote:"

# 2. Sa fiche : ce que les applis et WuOS lisent (ils vérifient la taille et l'empreinte).
size=$(stat -c %s "$apk")
sha=$(sha256sum "$apk" | cut -d' ' -f1)
printf '{"version":"1.%s","build":%s,"apk":"%s","sha256":"%s","size":%s}\n' "$build" "$build" "$name" "$sha" "$size" \
  > "$out/files/$dir/latest.json"
# --checksum : la fiche d'avant peut avoir la même taille et la même heure (deux dépôts dans la même seconde).
rsync -rt --checksum -e "$ssh" "$out/files/" "$remote:"
echo "Déposé : $dir/$name ($size octets, sha256 $sha)"

# 3. Le ménage : les APK au-delà des 3 derniers (par numéro de build).
if ! listing=$(rsync --list-only -e "$ssh" "$remote:$dir/"); then
  echo "::warning::Ménage de $dir/ impossible (liste refusée) : les anciens APK restent."
  exit 0
fi
mapfile -t old < <(awk '{print $NF}' <<< "$listing" | grep -E -- '-v[0-9]+\.apk$' \
  | sed -E 's/^(.*-v([0-9]+)\.apk)$/\2 \1/' | sort -n | head -n -3 | cut -d' ' -f2-)
if [ "${#old[@]}" -gt 0 ]; then
  filters=()
  for file in "${old[@]}"; do filters+=("--include=$file"); done
  # Seuls les fichiers nommés sont concernés : tout le reste est exclu, donc gardé.
  if rsync -r --delete "${filters[@]}" --exclude='*' -e "$ssh" "$out/empty/" "$remote:$dir/"; then
    echo "Retirés : ${old[*]}"
  else
    echo "::warning::Ménage de $dir/ impossible : les anciens APK restent."
  fi
fi
