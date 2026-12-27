#!/bin/sh
set -eu
name=restore_test_$$
pg(){ docker compose exec -T postgres "$@"; }
pg createdb -U hgp "$name"
trap 'pg dropdb -U hgp "$name"' EXIT
pg pg_restore -U hgp -d "$name" --exit-on-error < "$1"
pg psql -U hgp -d "$name" -v ON_ERROR_STOP=1 -c 'SELECT count(*) FROM "Entry"; SELECT count(*) FROM "Inquiry";'
