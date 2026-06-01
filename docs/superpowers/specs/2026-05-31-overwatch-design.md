# Overwatch Design Spec

**Date:** 2026-05-31  
**Status:** Approved  
**npm package:** `overwatchai`

---

## Overview

Overwatch is a simplified rebuild of offwatch — an AI agent orchestration and monitoring tool — restructured as a single npm package. The core motivation is eliminating the monorepo maintenance burden: one codebase, one install, one publish.

---

## Goals

- **1 spot:** All source code in a single `package.json` workspace — no pnpm monorepo, no workspace packages
- **1 install:** `npm install` at the repo root installs everything
- **1 publish:** `npm publish` from the root ships exactly one package (`overwatchai`)
- **Web UI:** React-based monitoring interface, pre-built at publish time
- **Docker:** Single-stage-friendly Dockerfile, lean production image

---

## Non-Goals

- Plugin SDK or external adapter system (adapters are built-in only)
- Postgres database (SQLite chosen; migration path to Postgres documented)
- Monorepo / workspace structure

---

## Project Structure

```
overwatch/
├── src/
│   ├── cli/              # CLI entry point (commander.js)
│   │   └── index.ts
│   ├── server/           # Express server, routes, WebSocket
│   │   └── index.ts
│   ├── db/               # Drizzle schema, migrations, SQLite client
│   │   ├── schema.ts
│   │   ├── client.ts
│   │   └── migrations/
│   ├── adapters/         # All AI agent adapters as plain TS modules
│   │   ├── types.ts      # Shared Adapter interface
│   │   ├── claude-local.ts
│   │   ├── codex-local.ts
│   │   ├── cursor-local.ts
│   │   ├── gemini-local.ts
│   │   └── opencode-local.ts
│   └── ui/               # React/Vite source
│       ├── index.html
│       └── src/
├── scripts/
│   ├── build.sh          # Full build: Vite → esbuild → copy ui-dist
│   └── release.sh        # Typecheck → build → version bump → npm publish
├── dist/                 # esbuild output (gitignored)
│   └── overwatchai.cjs
├── ui-dist/              # Vite output (gitignored)
├── package.json
├── tsconfig.json
├── vite.config.ts
├── esbuild.config.mjs
├── drizzle.config.ts
└── Dockerfile
```

---

## Build Pipeline

`npm run build` executes `scripts/build.sh`:

1. **`vite build`** — compiles `src/ui/` → `ui-dist/` (~5s)
2. **`esbuild`** — bundles `src/cli/index.ts` + `src/server/` → `dist/overwatchai.cjs` (~2s)
3. **`cp ui-dist → dist/ui-dist`** — embeds UI alongside the bundle for runtime serving

The server locates `ui-dist/` relative to `dist/overwatchai.cjs` at runtime, so it works both when installed globally and when run via `npx`.

### Development

```bash
npm run dev       # tsx src/server/index.ts  (no build step)
npm run dev:ui    # vite dev server with HMR
```

In `NODE_ENV=development` the server proxies UI requests to Vite's dev server. The two can run concurrently.

### `package.json` scripts

```json
{
  "scripts": {
    "dev": "tsx src/server/index.ts",
    "dev:ui": "vite",
    "build": "./scripts/build.sh",
    "typecheck": "tsc --noEmit",
    "test": "vitest",
    "db:migrate": "drizzle-kit migrate",
    "db:generate": "drizzle-kit generate",
    "release": "./scripts/release.sh"
  }
}
```

---

## Release Workflow

`scripts/release.sh` (~30 lines):

1. `tsc --noEmit` — typecheck
2. `npm run build` — full build
3. Bump version in `package.json`
4. `npm publish --access public`
5. `git tag vX.Y.Z && git push --tags`

One script, one package, no version sync across workspace packages.

---

## Database

- **Driver:** `better-sqlite3`
- **ORM:** Drizzle ORM (`drizzle-orm` + `drizzle-kit`)
- **Default path:** `~/.overwatch/overwatch.db` (local), `/overwatch-data/overwatch.db` (Docker)
- **Migrations:** `src/db/migrations/` — run via `npm run db:migrate`

### Postgres Migration Path

If Postgres is needed in future:
1. Swap `better-sqlite3` for `postgres` driver (~1 import change)
2. Update `drizzle.config.ts` dialect
3. Rename `sqliteTable` → `pgTable` in schema files (mechanical find-and-replace)
4. Re-run `drizzle-kit generate` to produce Postgres SQL
5. Write one-time data migration script if live data exists

Estimated effort: ~half a day.

---

## Server

- **Framework:** Express 5
- **Auth:** `better-auth`
- **Real-time:** WebSocket (`ws`) for agent status streaming to the UI
- **UI serving:** Serves `dist/ui-dist/` in production; proxies to `http://localhost:5173` in development
- **Port:** `3100` (default, configurable via `PORT` env var)

---

## Adapters

All adapters live in `src/adapters/` as plain TypeScript modules. Adding a new adapter = adding one file that implements the shared `Adapter` interface. No SDK package, no plugin registration system.

```typescript
// src/adapters/types.ts
export interface Adapter {
  name: string
  start(config: AdapterConfig): Promise<void>
  stop(): Promise<void>
  status(): AdapterStatus
}
```

Initial adapters: `claude-local`, `codex-local`, `cursor-local`, `gemini-local`, `opencode-local`.

---

## CLI

Entry point: `src/cli/index.ts` (Commander.js)

| Command | Description |
|---|---|
| `overwatch start` | Start server, open browser |
| `overwatch stop` | Stop running server |
| `overwatch status` | Show agent status |
| `overwatch logs` | Tail server logs |

---

## Dockerfile

```dockerfile
FROM node:lts AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS build
COPY . .
RUN npm run build

FROM node:lts AS production
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY --from=build /app/package.json ./
COPY --from=build /app/package-lock.json ./
RUN npm ci --omit=dev

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3100

VOLUME ["/overwatch-data"]
EXPOSE 3100
CMD ["node", "dist/overwatchai.cjs"]
```

Three stages. One `COPY package.json`. One build command. SQLite data persisted via the `/overwatch-data` volume.

> **Note:** `better-sqlite3` is a native addon. Using `node:lts` (not `-slim`) ensures the build toolchain is available for native compilation in both the `deps` and `production` stages. If image size is a concern, a multi-step approach with `node-gyp` pre-built binaries can be added later.

---

## npm Package

- **Name:** `overwatchai`
- **Install:** `npm install -g overwatchai` or `npx overwatchai`
- **Bin:** `overwatch` → `dist/overwatchai.cjs`
- **Published files:** `dist/` only (bundle + ui-dist)

---

## Key Dependencies

| Dependency | Purpose |
|---|---|
| `express` | HTTP server |
| `better-sqlite3` | SQLite driver |
| `drizzle-orm` | ORM |
| `drizzle-kit` | Migrations CLI |
| `better-auth` | Authentication |
| `ws` | WebSocket |
| `commander` | CLI framework |
| `tsx` | Dev-time TypeScript runner |
| `esbuild` | Production bundler |
| `vite` | UI build tool |
| `react`, `react-dom` | UI framework |
| `vitest` | Test runner |
| `typescript` | Type checker |
