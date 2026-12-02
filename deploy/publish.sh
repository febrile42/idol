#!/bin/sh
# Build and publish the game to https://idol.joshgister.com (Worker "idol", static asset only).
set -e
cd "$(dirname "$0")/.."
node build.js
cp dist/idol.html deploy/public/index.html
cd deploy && wrangler deploy
