#!/bin/sh
# Build the checked-out commit and publish it to https://idol-staging.joshgister.com (Worker "idol-staging").
# The live game is not touched: that is publish.sh. Settings shows the version as 0.5.0-staging.<commit>.
set -e
cd "$(dirname "$0")/.."
[ -z "$(git status --porcelain -- src deploy/public)" ] || { echo "commit src/ and deploy/public/ first: staging names the commit it was built from"; exit 1; }
sha=$(git rev-parse --short HEAD)
out=deploy/staging/public
node build.js
rm -rf "$out" && mkdir -p "$out"
cp deploy/public/* "$out"/
sed "s/I\.VERSION = '\([^']*\)'/I.VERSION = '\1-staging.$sha'/" dist/idol.html > "$out/index.html"
grep -q "staging\.$sha" "$out/index.html" || { echo "the version was not stamped"; exit 1; }
sed 's/"Clockwork Idol"/"Idol Staging"/' deploy/public/manifest.webmanifest > "$out/manifest.webmanifest"
cd deploy/staging && wrangler deploy "$@"
