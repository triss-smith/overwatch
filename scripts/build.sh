#!/usr/bin/env bash
set -euo pipefail
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"

echo "==> Building Overwatch"

echo "  [1/4] Type-checking..."
cd "$REPO_ROOT" && npx tsc --noEmit

echo "  [2/4] Building UI (Vite)..."
cd "$REPO_ROOT"
npx vite build

echo "  [3/4] Bundling CLI + server (esbuild)..."
cd "$REPO_ROOT"
node --input-type=module -e "
import esbuild from 'esbuild';
import config from './esbuild.config.mjs';
await esbuild.build(config);
"

echo "  [3.5/4] Copying migrations into dist/..."
rm -rf "$REPO_ROOT/dist/migrations"
cp -r "$REPO_ROOT/src/db/migrations" "$REPO_ROOT/dist/migrations"

echo "  [4/4] Copying UI into dist/..."
rm -rf "$REPO_ROOT/dist/ui-dist"
cp -r "$REPO_ROOT/ui-dist" "$REPO_ROOT/dist/ui-dist"

echo ""
echo "Build complete."
echo "  Bundle: dist/overwatchai.cjs"
echo "  UI:     dist/ui-dist/"
