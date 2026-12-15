#!/usr/bin/env bash
# Builds the app and publishes dist/ to the gh-pages branch, which GitHub Pages serves.
# Uses your normal git credentials for the origin remote.
set -euo pipefail
cd "$(dirname "$0")/.."
remote="$(git remote get-url origin)"
npm run build
touch dist/.nojekyll
cd dist
rm -rf .git
git init -q -b gh-pages
git add -A
git commit -q -m "Deploy $(git -C .. rev-parse --short HEAD)"
git push -f "$remote" gh-pages
rm -rf .git
echo "Deployed. GitHub Pages will update in a minute or two."
