#!/bin/bash
set -eu
cd "$(dirname "$0")"
if [ ! -f .env ]; then
  node init.mjs --desk
fi
grep -Eq '^DATABASE_URL=postgresql://hgp:[a-f0-9]+@127.0.0.1:15438/hgp$' .env || { echo "请检查独立库配置"; exit 1; }
[ -x node_modules/.bin/prisma ] || npm ci --ignore-scripts
docker compose -p soho-huanyu-desk -f compose.desk.yml up -d --wait postgres
node_modules/.bin/prisma generate --schema apps/api/prisma/schema.prisma
node_modules/.bin/prisma migrate deploy --schema apps/api/prisma/schema.prisma
npm run build -w @hgp/api
if [ ! -f .env.desk-key ]; then
  node -e "require('fs').writeFileSync('.env.desk-key',require('crypto').randomBytes(32).toString('hex'),{mode:0o600,flag:'wx'})"
fi
exec env DESK_LOCAL=1 node apps/api/dist/main.js
