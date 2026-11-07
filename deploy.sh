#!/bin/sh
# Build, test and deploy to Cloudflare. Reads CLOUDFLARE_ACCOUNT_ID and AVATAR_RESOLVER_URL from .env (not committed).
set -e
cd "$(dirname "$0")"
[ -f .env ] && { set -a; . ./.env; set +a; }
npm run build
npm test
if [ -n "$AVATAR_RESOLVER_URL" ]; then
  npx --yes --package=node@22 --package=wrangler -c "wrangler deploy --var AVATAR_RESOLVER_URL:$AVATAR_RESOLVER_URL"
else
  npx --yes --package=node@22 --package=wrangler -c "wrangler deploy"
fi
