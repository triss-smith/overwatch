#!/usr/bin/env bash
set -euo pipefail
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"

channel="${1:-}"
dry_run=false
[[ "${2:-}" == "--dry-run" ]] && dry_run=true

if [[ "$channel" != "stable" && "$channel" != "canary" ]]; then
  echo "Usage: ./scripts/release.sh <stable|canary> [--dry-run]"
  exit 1
fi

cd "$REPO_ROOT"

echo "==> Release: $channel"

echo "  [1/5] Type-checking..."
npx tsc --noEmit

echo "  [2/5] Running tests..."
npm run test

echo "  [3/5] Building..."
npm run build

CURRENT_VERSION="$(node -p "require('./package.json').version")"
DATE="$(date -u +%Y.%-m%d)"

# Find next patch: count existing tags for today's date
PATCH=0
while git tag -l "v${DATE}.${PATCH}" | grep -q .; do
  PATCH=$((PATCH + 1))
done

NEW_VERSION="${DATE}.${PATCH}"
[[ "$channel" == "canary" ]] && NEW_VERSION="${NEW_VERSION}-canary"

echo "  [4/5] Version: $CURRENT_VERSION → $NEW_VERSION"

if [[ "$dry_run" == "true" ]]; then
  echo "  [dry-run] Would publish overwatchai@$NEW_VERSION"
  echo "Dry run complete."
  exit 0
fi

# Bump version in package.json
npm version "$NEW_VERSION" --no-git-tag-version

if [[ "$channel" == "canary" ]]; then
  npm publish --access public --tag canary
else
  npm publish --access public --tag latest
fi

git tag "v$NEW_VERSION"
echo ""
echo "  [5/5] Published overwatchai@$NEW_VERSION"
echo "  Next: git push --tags"
