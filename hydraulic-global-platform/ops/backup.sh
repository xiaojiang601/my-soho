#!/bin/sh
set -eu
umask 077
mkdir -p backups
f="backups/hgp-$(date -u +%Y%m%dT%H%M%SZ).dump"
docker compose exec -T postgres pg_dump -U hgp -Fc hgp > "$f.tmp"
docker compose exec -T postgres pg_restore -l < "$f.tmp" >/dev/null
mv "$f.tmp" "$f"
echo "$f"
