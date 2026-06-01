# Overwatch Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build `overwatchai` — a single-package npm tool for monitoring and orchestrating AI agent teams, with a React web UI, SQLite database, Express server, and built-in adapters for popular AI CLIs.

**Architecture:** All source lives in one `package.json` repo (no monorepo). The CLI entry point starts an Express 5 server that serves a pre-built React UI and a REST + WebSocket API. esbuild bundles CLI + server into `dist/overwatchai.cjs`; Vite builds the UI into `ui-dist/` which is then copied to `dist/ui-dist/`. SQLite via `better-sqlite3` + Drizzle ORM. All adapters are plain TypeScript files in `src/adapters/`.

**Tech Stack:** Node.js ≥20, TypeScript 5, Express 5, better-sqlite3, Drizzle ORM + drizzle-kit, better-auth, ws, Commander.js, React 19, Vite 6, esbuild, vitest

---

## File Map

```
src/
  cli/index.ts              — Commander.js entry: start, stop, status, logs commands
  server/index.ts           — Express app + HTTP server startup
  server/auth.ts            — better-auth setup (session cookie auth)
  server/ui-server.ts       — static UI serving in production
  server/ws.ts              — WebSocket broadcast hub (agent status + log streaming)
  server/routes/agents.ts   — REST: CRUD for agents
  server/routes/sessions.ts — REST: list sessions per agent
  server/routes/logs.ts     — REST: list logs per session
  server/context.ts         — shared AppContext (db, adapters, wss) wired up once
  db/schema.ts              — Drizzle SQLite schema (agents, sessions, logs tables)
  db/client.ts              — SQLite connection + Drizzle instance factory
  db/index.ts               — re-exports
  adapters/types.ts         — Adapter interface + shared types
  adapters/manager.ts       — AdapterManager: registry + lifecycle
  adapters/claude-local.ts  — spawns `claude` subprocess
  adapters/codex-local.ts   — spawns `npx @openai/codex`
  adapters/cursor-local.ts  — spawns `cursor --headless`
  adapters/gemini-local.ts  — spawns `npx @google/gemini-cli`
  adapters/opencode-local.ts— spawns `opencode`
  adapters/index.ts         — re-exports all adapters + manager
  ui/index.html             — Vite HTML entry
  ui/src/main.tsx           — React root mount
  ui/src/App.tsx            — top-level layout + WebSocket connection
  ui/src/components/AgentList.tsx   — lists agents with status badges
  ui/src/components/LogViewer.tsx   — streams logs for selected agent
scripts/
  build.sh                  — vite build → esbuild bundle → copy ui-dist
  release.sh                — typecheck → build → version bump → npm publish → git tag
drizzle.config.ts           — Drizzle kit config (sqlite, points at src/db/schema.ts)
esbuild.config.mjs          — CJS bundle config (all npm deps external)
vite.config.ts              — Vite config (root: src/ui, outDir: ../../ui-dist)
package.json                — single source of truth
tsconfig.json               — strict ESNext, excludes src/ui
Dockerfile                  — 3-stage: deps → build → production
```

---

### Task 1: Project scaffolding

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `.gitignore`
- Create: `.env.example`
- Create: `.npmrc`

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "overwatchai",
  "version": "0.1.0",
  "description": "Overwatch — monitor and orchestrate AI agent teams",
  "type": "module",
  "bin": {
    "overwatch": "dist/overwatchai.cjs"
  },
  "files": ["dist"],
  "engines": { "node": ">=20" },
  "scripts": {
    "dev": "tsx src/server/index.ts",
    "dev:ui": "vite",
    "build": "bash scripts/build.sh",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "db:generate": "drizzle-kit generate",
    "db:migrate": "drizzle-kit migrate",
    "release": "bash scripts/release.sh"
  },
  "dependencies": {
    "better-auth": "^1.4.18",
    "better-sqlite3": "^11.0.0",
    "commander": "^13.0.0",
    "drizzle-orm": "^0.38.4",
    "express": "^5.1.0",
    "open": "^11.0.0",
    "ws": "^8.19.0",
    "zod": "^3.24.2"
  },
  "devDependencies": {
    "@types/better-sqlite3": "^7.6.0",
    "@types/express": "^5.0.0",
    "@types/node": "^24.0.0",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "@types/ws": "^8.18.1",
    "@vitejs/plugin-react": "^4.0.0",
    "drizzle-kit": "^0.30.0",
    "esbuild": "^0.27.3",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "tsx": "^4.19.2",
    "typescript": "^5.7.3",
    "vite": "^6.1.0",
    "vitest": "^3.0.5"
  }
}
```

- [ ] **Step 2: Run `npm install`**

```bash
npm install
```

Expected: `node_modules/` created, `package-lock.json` written.

- [ ] **Step 3: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022"],
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "types": ["node"]
  },
  "include": ["src/**/*.ts"],
  "exclude": ["src/ui", "node_modules", "dist", "ui-dist"]
}
```

- [ ] **Step 4: Create `.gitignore`**

```
node_modules/
dist/
ui-dist/
*.db
*.db-shm
*.db-wal
.env
```

- [ ] **Step 5: Create `.env.example`**

```
PORT=3100
HOST=0.0.0.0
OVERWATCH_HOME=~/.overwatch
BETTER_AUTH_SECRET=change-me-in-production
```

- [ ] **Step 6: Create `.npmrc`**

```
engine-strict=true
```

- [ ] **Step 7: Verify TypeScript resolves**

```bash
npx tsc --version
```

Expected: `Version 5.x.x`

- [ ] **Step 8: Commit**

```bash
git add package.json package-lock.json tsconfig.json .gitignore .env.example .npmrc
git commit -m "chore: project scaffolding"
```

---

### Task 2: Build pipeline

**Files:**
- Create: `esbuild.config.mjs`
- Create: `vite.config.ts`
- Create: `scripts/build.sh`
- Create: `src/ui/index.html` (placeholder)
- Create: `src/ui/src/main.tsx` (placeholder)
- Create: `src/cli/index.ts` (placeholder)

- [ ] **Step 1: Create `esbuild.config.mjs`**

All npm dependencies stay external — they're installed at runtime via `npm ci --omit=dev`.

```javascript
import { readFileSync } from 'fs'

const pkg = JSON.parse(readFileSync('./package.json', 'utf8'))
const external = [
  ...Object.keys(pkg.dependencies ?? {}),
  ...Object.keys(pkg.devDependencies ?? {}),
  'node:*',
]

export default {
  entryPoints: ['src/cli/index.ts'],
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  outfile: 'dist/overwatchai.cjs',
  external,
  sourcemap: true,
}
```

- [ ] **Step 2: Create `vite.config.ts`**

```typescript
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  root: 'src/ui',
  build: {
    outDir: '../../ui-dist',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3100',
      '/ws': { target: 'ws://localhost:3100', ws: true },
    },
  },
})
```

- [ ] **Step 3: Create placeholder UI files**

`src/ui/index.html`:
```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Overwatch</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

`src/ui/src/main.tsx`:
```tsx
import React from 'react'
import { createRoot } from 'react-dom/client'

createRoot(document.getElementById('root')!).render(<div>Overwatch</div>)
```

- [ ] **Step 4: Create placeholder CLI entry**

`src/cli/index.ts`:
```typescript
// placeholder — filled in Task 9
console.log('overwatch v0.1.0')
```

- [ ] **Step 5: Create `scripts/build.sh`**

```bash
#!/usr/bin/env bash
set -euo pipefail
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"

echo "==> Building Overwatch"

echo "  [1/4] Type-checking..."
cd "$REPO_ROOT" && npx tsc --noEmit

echo "  [2/4] Building UI (Vite)..."
npx vite build

echo "  [3/4] Bundling CLI + server (esbuild)..."
node --input-type=module -e "
import esbuild from 'esbuild';
import config from '$REPO_ROOT/esbuild.config.mjs';
await esbuild.build(config);
"

echo "  [4/4] Copying UI into dist/..."
rm -rf "$REPO_ROOT/dist/ui-dist"
cp -r "$REPO_ROOT/ui-dist" "$REPO_ROOT/dist/ui-dist"

echo ""
echo "Build complete."
echo "  Bundle: dist/overwatchai.cjs"
echo "  UI:     dist/ui-dist/"
```

- [ ] **Step 6: Make build script executable**

```bash
git update-index --chmod=+x scripts/build.sh
```

- [ ] **Step 7: Run the build to verify it works end-to-end**

```bash
npm run build
```

Expected output:
```
==> Building Overwatch
  [1/4] Type-checking...
  [2/4] Building UI (Vite)...
  [3/4] Bundling CLI + server (esbuild)...
  [4/4] Copying UI into dist/...

Build complete.
  Bundle: dist/overwatchai.cjs
  UI:     dist/ui-dist/
```

Verify files exist:
```bash
ls dist/overwatchai.cjs dist/ui-dist/index.html
```

- [ ] **Step 8: Commit**

```bash
git add esbuild.config.mjs vite.config.ts scripts/build.sh src/ui/ src/cli/index.ts
git commit -m "chore: build pipeline (esbuild + vite)"
```

---

### Task 3: Database schema and client

**Files:**
- Create: `drizzle.config.ts`
- Create: `src/db/schema.ts`
- Create: `src/db/client.ts`
- Create: `src/db/index.ts`
- Create: `src/db/schema.test.ts`

- [ ] **Step 1: Create `drizzle.config.ts`**

```typescript
import { defineConfig } from 'drizzle-kit'
import { homedir } from 'os'
import { join } from 'path'

const defaultDb = join(
  process.env.OVERWATCH_HOME ?? join(homedir(), '.overwatch'),
  'overwatch.db'
)

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './src/db/migrations',
  dialect: 'sqlite',
  dbCredentials: {
    url: process.env.OVERWATCH_DB_PATH ?? defaultDb,
  },
})
```

- [ ] **Step 2: Create `src/db/schema.ts`**

```typescript
import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core'

export const agents = sqliteTable('agents', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  adapter: text('adapter').notNull(),
  status: text('status', { enum: ['idle', 'running', 'stopped', 'error'] })
    .notNull()
    .default('idle'),
  workdir: text('workdir').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
})

export const sessions = sqliteTable('sessions', {
  id: text('id').primaryKey(),
  agentId: text('agent_id')
    .notNull()
    .references(() => agents.id),
  status: text('status', { enum: ['running', 'completed', 'failed'] })
    .notNull()
    .default('running'),
  startedAt: integer('started_at', { mode: 'timestamp' }).notNull(),
  endedAt: integer('ended_at', { mode: 'timestamp' }),
})

export const logs = sqliteTable('logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  sessionId: text('session_id')
    .notNull()
    .references(() => sessions.id),
  level: text('level', { enum: ['info', 'warn', 'error', 'debug'] })
    .notNull()
    .default('info'),
  message: text('message').notNull(),
  timestamp: integer('timestamp', { mode: 'timestamp' }).notNull(),
})
```

- [ ] **Step 3: Write the failing test**

`src/db/schema.test.ts`:
```typescript
import { describe, it, expect } from 'vitest'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { agents, sessions, logs } from './schema.js'
import { eq } from 'drizzle-orm'

function makeTestDb() {
  const sqlite = new Database(':memory:')
  sqlite.exec(`
    CREATE TABLE agents (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, adapter TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'idle', workdir TEXT NOT NULL,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    );
    CREATE TABLE sessions (
      id TEXT PRIMARY KEY, agent_id TEXT NOT NULL REFERENCES agents(id),
      status TEXT NOT NULL DEFAULT 'running',
      started_at INTEGER NOT NULL, ended_at INTEGER
    );
    CREATE TABLE logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL REFERENCES sessions(id),
      level TEXT NOT NULL DEFAULT 'info',
      message TEXT NOT NULL, timestamp INTEGER NOT NULL
    );
  `)
  return drizzle(sqlite)
}

const NOW = new Date()

describe('database schema', () => {
  it('inserts and retrieves an agent', () => {
    const db = makeTestDb()
    db.insert(agents).values({ id: 'a1', name: 'Test', adapter: 'claude-local', workdir: '/tmp', createdAt: NOW, updatedAt: NOW }).run()
    const rows = db.select().from(agents).where(eq(agents.id, 'a1')).all()
    expect(rows).toHaveLength(1)
    expect(rows[0].name).toBe('Test')
    expect(rows[0].status).toBe('idle')
  })

  it('inserts a session linked to an agent', () => {
    const db = makeTestDb()
    db.insert(agents).values({ id: 'a1', name: 'A', adapter: 'claude-local', workdir: '/tmp', createdAt: NOW, updatedAt: NOW }).run()
    db.insert(sessions).values({ id: 's1', agentId: 'a1', startedAt: NOW }).run()
    const rows = db.select().from(sessions).where(eq(sessions.agentId, 'a1')).all()
    expect(rows).toHaveLength(1)
    expect(rows[0].status).toBe('running')
  })

  it('inserts log entries linked to a session', () => {
    const db = makeTestDb()
    db.insert(agents).values({ id: 'a1', name: 'A', adapter: 'claude-local', workdir: '/tmp', createdAt: NOW, updatedAt: NOW }).run()
    db.insert(sessions).values({ id: 's1', agentId: 'a1', startedAt: NOW }).run()
    db.insert(logs).values({ sessionId: 's1', message: 'hello world', timestamp: NOW }).run()
    const rows = db.select().from(logs).where(eq(logs.sessionId, 's1')).all()
    expect(rows).toHaveLength(1)
    expect(rows[0].message).toBe('hello world')
    expect(rows[0].level).toBe('info')
  })
})
```

- [ ] **Step 4: Run test to verify it fails**

```bash
npm test
```

Expected: FAIL — `Cannot find module './schema.js'` (schema file doesn't exist yet in test run, or import error)

- [ ] **Step 5: Create `src/db/client.ts`**

```typescript
import { existsSync, mkdirSync } from 'fs'
import { dirname, join } from 'path'
import { homedir } from 'os'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import * as schema from './schema.js'

export function resolveDbPath(): string {
  if (process.env.OVERWATCH_DB_PATH) return process.env.OVERWATCH_DB_PATH
  const home = process.env.OVERWATCH_HOME ?? join(homedir(), '.overwatch')
  return join(home, 'overwatch.db')
}

export function createDb(dbPath?: string) {
  const path = dbPath ?? resolveDbPath()
  const dir = dirname(path)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  const sqlite = new Database(path)
  sqlite.pragma('journal_mode = WAL')
  sqlite.pragma('foreign_keys = ON')
  return drizzle(sqlite, { schema })
}

export type Db = ReturnType<typeof createDb>
```

- [ ] **Step 6: Create `src/db/index.ts`**

```typescript
export { createDb, resolveDbPath } from './client.js'
export * from './schema.js'
export type { Db } from './client.js'
```

- [ ] **Step 7: Generate the initial migration**

```bash
npm run db:generate
```

Expected: `src/db/migrations/0000_initial.sql` (or similar) created.

- [ ] **Step 8: Run tests to verify they pass**

```bash
npm test
```

Expected: All 3 tests PASS.

- [ ] **Step 9: Commit**

```bash
git add drizzle.config.ts src/db/
git commit -m "feat: database schema and client (SQLite + Drizzle)"
```

---

### Task 4: Adapter types and manager

**Files:**
- Create: `src/adapters/types.ts`
- Create: `src/adapters/manager.ts`
- Create: `src/adapters/manager.test.ts`

- [ ] **Step 1: Create `src/adapters/types.ts`**

```typescript
export type AdapterStatus = 'idle' | 'running' | 'stopped' | 'error'

export interface AdapterConfig {
  agentId: string
  sessionId: string
  workdir: string
  env?: Record<string, string>
}

export interface LogEntry {
  level: 'info' | 'warn' | 'error' | 'debug'
  message: string
  timestamp: Date
}

export interface Adapter {
  readonly name: string
  start(config: AdapterConfig): Promise<void>
  stop(): Promise<void>
  status(): AdapterStatus
  onLog(handler: (entry: LogEntry) => void): void
}
```

- [ ] **Step 2: Write the failing test**

`src/adapters/manager.test.ts`:
```typescript
import { describe, it, expect } from 'vitest'
import { AdapterManager } from './manager.js'
import type { Adapter, AdapterConfig, AdapterStatus, LogEntry } from './types.js'

function makeMockAdapter(name: string): Adapter {
  let _status: AdapterStatus = 'idle'
  const _logHandlers: Array<(e: LogEntry) => void> = []
  return {
    name,
    async start(_: AdapterConfig) { _status = 'running' },
    async stop() { _status = 'stopped' },
    status() { return _status },
    onLog(h) { _logHandlers.push(h) },
  }
}

describe('AdapterManager', () => {
  it('registers and detects adapters by name', () => {
    const m = new AdapterManager()
    m.register('claude-local', () => makeMockAdapter('claude-local'))
    expect(m.has('claude-local')).toBe(true)
    expect(m.has('unknown')).toBe(false)
  })

  it('starts an adapter and tracks status by agentId', async () => {
    const m = new AdapterManager()
    m.register('claude-local', () => makeMockAdapter('claude-local'))
    await m.start('agent-1', 'claude-local', { agentId: 'agent-1', sessionId: 's1', workdir: '/tmp' })
    expect(m.statusOf('agent-1')).toBe('running')
  })

  it('stops a running adapter', async () => {
    const m = new AdapterManager()
    m.register('claude-local', () => makeMockAdapter('claude-local'))
    await m.start('agent-1', 'claude-local', { agentId: 'agent-1', sessionId: 's1', workdir: '/tmp' })
    await m.stop('agent-1')
    expect(m.statusOf('agent-1')).toBe('stopped')
  })

  it('throws when starting with an unknown adapter name', async () => {
    const m = new AdapterManager()
    await expect(
      m.start('agent-1', 'no-such-adapter', { agentId: 'agent-1', sessionId: 's1', workdir: '/tmp' })
    ).rejects.toThrow('Unknown adapter: no-such-adapter')
  })

  it('returns idle for unknown agentId', () => {
    const m = new AdapterManager()
    expect(m.statusOf('never-started')).toBe('idle')
  })

  it('forwards log entries to registered onLog handlers', async () => {
    const m = new AdapterManager()
    const adapter = makeMockAdapter('claude-local')
    m.register('claude-local', () => adapter)
    const received: string[] = []
    m.onLog((_agentId, entry) => received.push(entry.message))
    await m.start('agent-1', 'claude-local', { agentId: 'agent-1', sessionId: 's1', workdir: '/tmp' })
    // Manually trigger log (adapter is a mock with no real subprocess)
    const logHandler = (adapter as any)._logHandlers?.[0]
    if (logHandler) logHandler({ level: 'info', message: 'hello', timestamp: new Date() })
    expect(received).toContain('hello')
  })
})
```

- [ ] **Step 3: Run test to verify it fails**

```bash
npm test
```

Expected: FAIL — `Cannot find module './manager.js'`

- [ ] **Step 4: Create `src/adapters/manager.ts`**

```typescript
import type { Adapter, AdapterConfig, AdapterStatus, LogEntry } from './types.js'

type AdapterFactory = () => Adapter
type GlobalLogHandler = (agentId: string, entry: LogEntry) => void

export class AdapterManager {
  private factories = new Map<string, AdapterFactory>()
  private running = new Map<string, Adapter>()
  private logHandlers: GlobalLogHandler[] = []

  register(name: string, factory: AdapterFactory): void {
    this.factories.set(name, factory)
  }

  has(name: string): boolean {
    return this.factories.has(name)
  }

  async start(agentId: string, adapterName: string, config: AdapterConfig): Promise<void> {
    const factory = this.factories.get(adapterName)
    if (!factory) throw new Error(`Unknown adapter: ${adapterName}`)
    const adapter = factory()
    adapter.onLog((entry) => {
      for (const h of this.logHandlers) h(agentId, entry)
    })
    await adapter.start(config)
    this.running.set(agentId, adapter)
  }

  async stop(agentId: string): Promise<void> {
    const adapter = this.running.get(agentId)
    if (adapter) await adapter.stop()
  }

  statusOf(agentId: string): AdapterStatus {
    return this.running.get(agentId)?.status() ?? 'idle'
  }

  onLog(handler: GlobalLogHandler): void {
    this.logHandlers.push(handler)
  }
}
```

- [ ] **Step 5: Run tests to verify they pass**

```bash
npm test
```

Expected: All 6 adapter manager tests PASS.

- [ ] **Step 6: Commit**

```bash
git add src/adapters/types.ts src/adapters/manager.ts src/adapters/manager.test.ts
git commit -m "feat: adapter types and manager"
```

---

### Task 5: Adapter implementations

**Files:**
- Create: `src/adapters/claude-local.ts`
- Create: `src/adapters/codex-local.ts`
- Create: `src/adapters/cursor-local.ts`
- Create: `src/adapters/gemini-local.ts`
- Create: `src/adapters/opencode-local.ts`
- Create: `src/adapters/index.ts`
- Create: `src/adapters/claude-local.test.ts`

Each adapter spawns a subprocess, pipes stdout/stderr as log entries, and tracks process lifecycle as status.

- [ ] **Step 1: Write the failing test for `claude-local`**

`src/adapters/claude-local.test.ts`:
```typescript
import { describe, it, expect } from 'vitest'
import { ClaudeLocalAdapter } from './claude-local.js'

describe('ClaudeLocalAdapter', () => {
  it('has the correct name', () => {
    expect(new ClaudeLocalAdapter().name).toBe('claude-local')
  })

  it('starts with idle status', () => {
    expect(new ClaudeLocalAdapter().status()).toBe('idle')
  })

  it('delivers log entries to registered handlers', () => {
    const adapter = new ClaudeLocalAdapter()
    const messages: string[] = []
    adapter.onLog((entry) => messages.push(entry.message))
    // Access the internal emit method for unit testing
    ;(adapter as any)._emitLog({ level: 'info', message: 'test line', timestamp: new Date() })
    expect(messages).toEqual(['test line'])
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npm test
```

Expected: FAIL — `Cannot find module './claude-local.js'`

- [ ] **Step 3: Create `src/adapters/claude-local.ts`**

```typescript
import { spawn, type ChildProcess } from 'child_process'
import type { Adapter, AdapterConfig, AdapterStatus, LogEntry } from './types.js'

export class ClaudeLocalAdapter implements Adapter {
  readonly name = 'claude-local'
  private _status: AdapterStatus = 'idle'
  private _proc: ChildProcess | null = null
  private _handlers: Array<(entry: LogEntry) => void> = []

  onLog(handler: (entry: LogEntry) => void): void {
    this._handlers.push(handler)
  }

  _emitLog(entry: LogEntry): void {
    for (const h of this._handlers) h(entry)
  }

  async start(config: AdapterConfig): Promise<void> {
    this._status = 'running'
    this._proc = spawn('claude', ['--print', '--output-format', 'stream-json'], {
      cwd: config.workdir,
      env: { ...process.env, ...config.env },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    this._proc.stdout?.on('data', (d: Buffer) =>
      this._emitLog({ level: 'info', message: d.toString().trimEnd(), timestamp: new Date() })
    )
    this._proc.stderr?.on('data', (d: Buffer) =>
      this._emitLog({ level: 'error', message: d.toString().trimEnd(), timestamp: new Date() })
    )
    this._proc.on('close', (code) => {
      this._status = code === 0 ? 'stopped' : 'error'
    })
  }

  async stop(): Promise<void> {
    this._proc?.kill('SIGTERM')
    this._status = 'stopped'
  }

  status(): AdapterStatus {
    return this._status
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npm test
```

Expected: All 3 `claude-local` tests PASS.

- [ ] **Step 5: Create the remaining four adapters**

Each follows the exact same pattern as `ClaudeLocalAdapter`. Copy the template below for each, substituting the class name, `name` field, and `spawn` command.

`src/adapters/codex-local.ts` — name: `'codex-local'`, command: `spawn('npx', ['@openai/codex'], ...)`
`src/adapters/cursor-local.ts` — name: `'cursor-local'`, command: `spawn('cursor', ['--headless'], ...)`
`src/adapters/gemini-local.ts` — name: `'gemini-local'`, command: `spawn('npx', ['@google/gemini-cli'], ...)`
`src/adapters/opencode-local.ts` — name: `'opencode-local'`, command: `spawn('opencode', [], ...)`

Template (substitute `ClassName`, `adapter-name`, and `spawn(...)` call):
```typescript
import { spawn, type ChildProcess } from 'child_process'
import type { Adapter, AdapterConfig, AdapterStatus, LogEntry } from './types.js'

export class CodexLocalAdapter implements Adapter {
  readonly name = 'codex-local'
  private _status: AdapterStatus = 'idle'
  private _proc: ChildProcess | null = null
  private _handlers: Array<(entry: LogEntry) => void> = []

  onLog(handler: (entry: LogEntry) => void): void { this._handlers.push(handler) }
  _emitLog(entry: LogEntry): void { for (const h of this._handlers) h(entry) }

  async start(config: AdapterConfig): Promise<void> {
    this._status = 'running'
    this._proc = spawn('npx', ['@openai/codex'], {
      cwd: config.workdir,
      env: { ...process.env, ...config.env },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    this._proc.stdout?.on('data', (d: Buffer) =>
      this._emitLog({ level: 'info', message: d.toString().trimEnd(), timestamp: new Date() })
    )
    this._proc.stderr?.on('data', (d: Buffer) =>
      this._emitLog({ level: 'error', message: d.toString().trimEnd(), timestamp: new Date() })
    )
    this._proc.on('close', (code) => { this._status = code === 0 ? 'stopped' : 'error' })
  }

  async stop(): Promise<void> { this._proc?.kill('SIGTERM'); this._status = 'stopped' }
  status(): AdapterStatus { return this._status }
}
```

- [ ] **Step 6: Create `src/adapters/index.ts`**

```typescript
export { ClaudeLocalAdapter } from './claude-local.js'
export { CodexLocalAdapter } from './codex-local.js'
export { CursorLocalAdapter } from './cursor-local.js'
export { GeminiLocalAdapter } from './gemini-local.js'
export { OpenCodeLocalAdapter } from './opencode-local.js'
export { AdapterManager } from './manager.js'
export type { Adapter, AdapterConfig, AdapterStatus, LogEntry } from './types.js'
```

- [ ] **Step 7: Commit**

```bash
git add src/adapters/
git commit -m "feat: adapter implementations (claude, codex, cursor, gemini, opencode)"
```

---

### Task 6: Server context and core

**Files:**
- Create: `src/server/context.ts`
- Create: `src/server/auth.ts`
- Create: `src/server/ui-server.ts`
- Create: `src/server/index.ts`

- [ ] **Step 1: Create `src/server/context.ts`**

Wires together the db, adapter manager, and (later) WebSocket hub into a single object threaded through the app.

```typescript
import { createDb, type Db } from '../db/index.js'
import {
  AdapterManager,
  ClaudeLocalAdapter,
  CodexLocalAdapter,
  CursorLocalAdapter,
  GeminiLocalAdapter,
  OpenCodeLocalAdapter,
} from '../adapters/index.js'

export interface AppContext {
  db: Db
  adapters: AdapterManager
}

export function createContext(): AppContext {
  const db = createDb()
  const adapters = new AdapterManager()
  adapters.register('claude-local', () => new ClaudeLocalAdapter())
  adapters.register('codex-local', () => new CodexLocalAdapter())
  adapters.register('cursor-local', () => new CursorLocalAdapter())
  adapters.register('gemini-local', () => new GeminiLocalAdapter())
  adapters.register('opencode-local', () => new OpenCodeLocalAdapter())
  return { db, adapters }
}
```

- [ ] **Step 2: Create `src/server/auth.ts`**

Minimal `better-auth` setup: email/password auth with SQLite storage. The auth instance is created once and mounted on the Express app.

```typescript
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import type { Db } from '../db/index.js'

export function createAuth(db: Db) {
  return betterAuth({
    database: drizzleAdapter(db, { provider: 'sqlite' }),
    secret: process.env.BETTER_AUTH_SECRET ?? 'dev-secret-change-me',
    emailAndPassword: { enabled: true },
  })
}
```

- [ ] **Step 3: Create `src/server/ui-server.ts`**

Serves built UI files in production. In dev, the UI runs separately on port 5173 with Vite's proxy config forwarding `/api` and `/ws` to the server.

```typescript
import { existsSync } from 'fs'
import { join, dirname } from 'path'
import express, { type Express } from 'express'

export function resolveUiDistPath(): string {
  // When running as the CJS bundle (node dist/overwatchai.cjs),
  // process.argv[1] is the bundle itself, so dirname is dist/
  const scriptDir = dirname(process.argv[1] ?? '')
  const candidates = [
    join(scriptDir, 'ui-dist'),           // production: dist/ui-dist/
    join(process.cwd(), 'dist', 'ui-dist'), // dev fallback
  ]
  return candidates.find(existsSync) ?? candidates[1]
}

export function setupUiServing(app: Express): void {
  const uiPath = resolveUiDistPath()
  if (!existsSync(uiPath)) {
    console.warn(`[overwatch] UI not found at ${uiPath}. In dev, run: npm run dev:ui`)
    return
  }
  app.use(express.static(uiPath))
  app.get('/*path', (_req, res) => res.sendFile(join(uiPath, 'index.html')))
}
```

- [ ] **Step 4: Create `src/server/index.ts`**

```typescript
import express from 'express'
import { createServer } from 'http'
import { createContext } from './context.js'
import { createAuth } from './auth.js'
import { setupUiServing } from './ui-server.js'
import { agentsRouter } from './routes/agents.js'
import { sessionsRouter } from './routes/sessions.js'
import { logsRouter } from './routes/logs.js'
import { setupWebSocket } from './ws.js'

const PORT = Number(process.env.PORT ?? 3100)
const HOST = process.env.HOST ?? '127.0.0.1'

export async function startServer() {
  const ctx = createContext()
  const auth = createAuth(ctx.db)
  const app = express()

  app.use(express.json())

  // Auth handler (better-auth handles its own routes under /api/auth)
  app.all('/api/auth/*path', (req, res) => auth.handler(req, res))

  // API routes
  app.use('/api/agents', agentsRouter(ctx))
  app.use('/api/sessions', sessionsRouter(ctx))
  app.use('/api/logs', logsRouter(ctx))

  // UI (production only — dev uses Vite dev server directly)
  if (process.env.NODE_ENV !== 'development') {
    setupUiServing(app)
  }

  const httpServer = createServer(app)
  setupWebSocket(httpServer, ctx)

  httpServer.listen(PORT, HOST, () => {
    console.log(`[overwatch] Server running at http://${HOST}:${PORT}`)
  })

  return httpServer
}

// Allow running directly: tsx src/server/index.ts
if (process.argv[1]?.endsWith('server/index.ts') || process.argv[1]?.endsWith('overwatchai.cjs')) {
  startServer().catch(console.error)
}
```

- [ ] **Step 5: Commit**

```bash
git add src/server/context.ts src/server/auth.ts src/server/ui-server.ts src/server/index.ts
git commit -m "feat: express server core, auth, and UI serving"
```

---

### Task 7: REST API routes

**Files:**
- Create: `src/server/routes/agents.ts`
- Create: `src/server/routes/sessions.ts`
- Create: `src/server/routes/logs.ts`
- Create: `src/server/routes/agents.test.ts`

- [ ] **Step 1: Write the failing test for agents route**

`src/server/routes/agents.test.ts`:
```typescript
import { describe, it, expect, beforeEach } from 'vitest'
import express from 'express'
import request from 'supertest'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { agents } from '../../db/schema.js'
import { agentsRouter } from './agents.js'
import type { AppContext } from '../context.js'
import { AdapterManager } from '../../adapters/index.js'

function makeTestContext(): AppContext {
  const sqlite = new Database(':memory:')
  sqlite.exec(`
    CREATE TABLE agents (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, adapter TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'idle', workdir TEXT NOT NULL,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    );
  `)
  const db = drizzle(sqlite)
  const adapters = new AdapterManager()
  return { db, adapters }
}

function makeApp(ctx: AppContext) {
  const app = express()
  app.use(express.json())
  app.use('/api/agents', agentsRouter(ctx))
  return app
}

describe('GET /api/agents', () => {
  it('returns empty array when no agents exist', async () => {
    const ctx = makeTestContext()
    const res = await request(makeApp(ctx)).get('/api/agents')
    expect(res.status).toBe(200)
    expect(res.body).toEqual([])
  })

  it('returns agents after creation', async () => {
    const ctx = makeTestContext()
    const now = new Date()
    ctx.db.insert(agents).values({ id: 'a1', name: 'My Agent', adapter: 'claude-local', workdir: '/tmp', createdAt: now, updatedAt: now }).run()
    const res = await request(makeApp(ctx)).get('/api/agents')
    expect(res.status).toBe(200)
    expect(res.body).toHaveLength(1)
    expect(res.body[0].name).toBe('My Agent')
  })
})

describe('POST /api/agents', () => {
  it('creates an agent and returns 201', async () => {
    const ctx = makeTestContext()
    const res = await request(makeApp(ctx))
      .post('/api/agents')
      .send({ name: 'New Agent', adapter: 'claude-local', workdir: '/tmp' })
    expect(res.status).toBe(201)
    expect(res.body.name).toBe('New Agent')
    expect(res.body.id).toBeTruthy()
  })

  it('returns 400 when required fields are missing', async () => {
    const ctx = makeTestContext()
    const res = await request(makeApp(ctx)).post('/api/agents').send({ name: 'Missing fields' })
    expect(res.status).toBe(400)
  })
})
```

Note: `supertest` must be added as a dev dependency before running.

- [ ] **Step 2: Add `supertest` dev dependency**

```bash
npm install --save-dev supertest @types/supertest
```

- [ ] **Step 3: Run test to verify it fails**

```bash
npm test
```

Expected: FAIL — `Cannot find module './agents.js'`

- [ ] **Step 4: Create `src/server/routes/agents.ts`**

```typescript
import { Router } from 'express'
import { randomUUID } from 'crypto'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { agents } from '../../db/schema.js'
import type { AppContext } from '../context.js'

const CreateAgentSchema = z.object({
  name: z.string().min(1),
  adapter: z.string().min(1),
  workdir: z.string().min(1),
})

export function agentsRouter(ctx: AppContext) {
  const router = Router()

  router.get('/', async (_req, res) => {
    const rows = await ctx.db.select().from(agents).all()
    res.json(rows)
  })

  router.get('/:id', async (req, res) => {
    const row = await ctx.db.select().from(agents).where(eq(agents.id, req.params.id)).get()
    if (!row) return res.status(404).json({ error: 'Agent not found' })
    res.json(row)
  })

  router.post('/', async (req, res) => {
    const parsed = CreateAgentSchema.safeParse(req.body)
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() })
    const now = new Date()
    const agent = { id: randomUUID(), ...parsed.data, status: 'idle' as const, createdAt: now, updatedAt: now }
    await ctx.db.insert(agents).values(agent)
    res.status(201).json(agent)
  })

  router.delete('/:id', async (req, res) => {
    await ctx.db.delete(agents).where(eq(agents.id, req.params.id))
    res.status(204).send()
  })

  return router
}
```

- [ ] **Step 5: Create `src/server/routes/sessions.ts`**

```typescript
import { Router } from 'express'
import { eq } from 'drizzle-orm'
import { sessions } from '../../db/schema.js'
import type { AppContext } from '../context.js'

export function sessionsRouter(ctx: AppContext) {
  const router = Router()

  router.get('/', async (req, res) => {
    const { agentId } = req.query
    const query = ctx.db.select().from(sessions)
    const rows = agentId
      ? await query.where(eq(sessions.agentId, String(agentId))).all()
      : await query.all()
    res.json(rows)
  })

  router.get('/:id', async (req, res) => {
    const row = await ctx.db.select().from(sessions).where(eq(sessions.id, req.params.id)).get()
    if (!row) return res.status(404).json({ error: 'Session not found' })
    res.json(row)
  })

  return router
}
```

- [ ] **Step 6: Create `src/server/routes/logs.ts`**

```typescript
import { Router } from 'express'
import { eq, desc } from 'drizzle-orm'
import { logs } from '../../db/schema.js'
import type { AppContext } from '../context.js'

export function logsRouter(ctx: AppContext) {
  const router = Router()

  router.get('/', async (req, res) => {
    const { sessionId } = req.query
    const query = ctx.db.select().from(logs).orderBy(desc(logs.id)).limit(200)
    const rows = sessionId
      ? await query.where(eq(logs.sessionId, String(sessionId))).all()
      : await query.all()
    res.json(rows)
  })

  return router
}
```

- [ ] **Step 7: Run tests to verify they pass**

```bash
npm test
```

Expected: All agents route tests PASS.

- [ ] **Step 8: Commit**

```bash
git add src/server/routes/
git commit -m "feat: REST API routes (agents, sessions, logs)"
```

---

### Task 8: WebSocket hub

**Files:**
- Create: `src/server/ws.ts`

The WebSocket hub broadcasts two event types to all connected clients:
- `agent:status` — when an adapter's status changes
- `agent:log` — when a log entry arrives from an adapter

- [ ] **Step 1: Create `src/server/ws.ts`**

```typescript
import { WebSocketServer, WebSocket } from 'ws'
import type { IncomingMessage, Server } from 'http'
import type { AppContext } from './context.js'

type WsEvent =
  | { type: 'agent:status'; agentId: string; status: string }
  | { type: 'agent:log'; agentId: string; level: string; message: string; timestamp: string }

export function setupWebSocket(server: Server, ctx: AppContext): WebSocketServer {
  const wss = new WebSocketServer({ server, path: '/ws' })

  function broadcast(event: WsEvent) {
    const payload = JSON.stringify(event)
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) client.send(payload)
    }
  }

  // Forward all adapter log entries to connected UI clients
  ctx.adapters.onLog((agentId, entry) => {
    broadcast({
      type: 'agent:log',
      agentId,
      level: entry.level,
      message: entry.message,
      timestamp: entry.timestamp.toISOString(),
    })
  })

  wss.on('connection', (ws: WebSocket, _req: IncomingMessage) => {
    ws.on('error', console.error)
  })

  return wss
}
```

- [ ] **Step 2: Wire WebSocket broadcast into the agents route for status changes**

Modify `src/server/routes/agents.ts` to accept a `broadcast` callback and call it when an agent starts/stops. Add a `broadcast` field to `AppContext` in `src/server/context.ts`.

Update `src/server/context.ts` — add `broadcast` field:
```typescript
export interface AppContext {
  db: Db
  adapters: AdapterManager
  broadcast: (event: { type: string; [key: string]: unknown }) => void
}

export function createContext(): AppContext {
  const db = createDb()
  const adapters = new AdapterManager()
  adapters.register('claude-local', () => new ClaudeLocalAdapter())
  adapters.register('codex-local', () => new CodexLocalAdapter())
  adapters.register('cursor-local', () => new CursorLocalAdapter())
  adapters.register('gemini-local', () => new GeminiLocalAdapter())
  adapters.register('opencode-local', () => new OpenCodeLocalAdapter())
  // broadcast is populated by setupWebSocket after the server starts
  return { db, adapters, broadcast: () => {} }
}
```

Update `src/server/index.ts` — replace `broadcast` after WebSocket setup:
```typescript
const wss = setupWebSocket(httpServer, ctx)
ctx.broadcast = (event) => {
  const payload = JSON.stringify(event)
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) client.send(payload)
  }
}
```

Update `src/server/routes/agents.ts` — add start/stop endpoints that broadcast status:
```typescript
router.post('/:id/start', async (req, res) => {
  const agent = await ctx.db.select().from(agents).where(eq(agents.id, req.params.id)).get()
  if (!agent) return res.status(404).json({ error: 'Agent not found' })
  const sessionId = randomUUID()
  const now = new Date()
  await ctx.db.insert(sessions).values({ id: sessionId, agentId: agent.id, startedAt: now })
  await ctx.adapters.start(agent.id, agent.adapter, { agentId: agent.id, sessionId, workdir: agent.workdir })
  await ctx.db.update(agents).set({ status: 'running', updatedAt: now }).where(eq(agents.id, agent.id))
  ctx.broadcast({ type: 'agent:status', agentId: agent.id, status: 'running' })
  res.json({ sessionId })
})

router.post('/:id/stop', async (req, res) => {
  const agent = await ctx.db.select().from(agents).where(eq(agents.id, req.params.id)).get()
  if (!agent) return res.status(404).json({ error: 'Agent not found' })
  await ctx.adapters.stop(agent.id)
  const now = new Date()
  await ctx.db.update(agents).set({ status: 'stopped', updatedAt: now }).where(eq(agents.id, agent.id))
  ctx.broadcast({ type: 'agent:status', agentId: agent.id, status: 'stopped' })
  res.status(204).send()
})
```

Also add the import for `sessions` and `update` at the top of `agents.ts`:
```typescript
import { eq } from 'drizzle-orm'
import { agents, sessions } from '../../db/schema.js'
```

- [ ] **Step 3: Update `agents.test.ts` to match the new `AppContext` shape**

Add `broadcast: vi.fn()` to `makeTestContext()`:
```typescript
import { vi } from 'vitest'

function makeTestContext(): AppContext {
  // ...existing db + adapters setup...
  return { db, adapters, broadcast: vi.fn() }
}
```

- [ ] **Step 4: Run tests to verify they still pass**

```bash
npm test
```

Expected: All tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server/ws.ts src/server/context.ts src/server/routes/agents.ts
git commit -m "feat: WebSocket hub + agent start/stop endpoints"
```

---

### Task 9: CLI entry point

**Files:**
- Modify: `src/cli/index.ts` (replace placeholder)

- [ ] **Step 1: Replace the placeholder CLI with the real implementation**

`src/cli/index.ts`:
```typescript
import { Command } from 'commander'
import { createRequire } from 'module'
import open from 'open'

const require = createRequire(import.meta.url)
const pkg = require('../../package.json') as { version: string }

const program = new Command()

program
  .name('overwatch')
  .description('Monitor and orchestrate AI agent teams')
  .version(pkg.version)

program
  .command('start')
  .description('Start the Overwatch server and open the UI in a browser')
  .option('-p, --port <port>', 'Port to listen on', '3100')
  .option('--no-open', 'Skip opening the browser')
  .action(async (opts) => {
    process.env.PORT = opts.port
    const { startServer } = await import('../server/index.js')
    const server = await startServer()
    if (opts.open) {
      setTimeout(() => open(`http://localhost:${opts.port}`), 500)
    }
    process.on('SIGINT', () => { server.close(); process.exit(0) })
    process.on('SIGTERM', () => { server.close(); process.exit(0) })
  })

program
  .command('status')
  .description('Show status of all agents')
  .option('-p, --port <port>', 'Server port', '3100')
  .action(async (opts) => {
    const res = await fetch(`http://localhost:${opts.port}/api/agents`)
    if (!res.ok) { console.error('Could not reach overwatch server. Is it running?'); process.exit(1) }
    const agentList = await res.json() as Array<{ id: string; name: string; adapter: string; status: string }>
    if (agentList.length === 0) { console.log('No agents registered.'); return }
    for (const a of agentList) {
      console.log(`  ${a.name} (${a.adapter}) — ${a.status}`)
    }
  })

program
  .command('logs')
  .description('Tail logs for a session')
  .requiredOption('-s, --session <id>', 'Session ID to tail')
  .option('-p, --port <port>', 'Server port', '3100')
  .action(async (opts) => {
    const res = await fetch(`http://localhost:${opts.port}/api/logs?sessionId=${opts.session}`)
    if (!res.ok) { console.error('Could not reach overwatch server.'); process.exit(1) }
    const entries = await res.json() as Array<{ level: string; message: string; timestamp: string }>
    for (const e of entries.reverse()) {
      console.log(`[${e.level}] ${e.timestamp}  ${e.message}`)
    }
  })

program.parse()
```

- [ ] **Step 2: Verify the build still passes with the real CLI**

```bash
npm run build
```

Expected: Build completes without errors. `dist/overwatchai.cjs` exists.

- [ ] **Step 3: Smoke-test the bundle**

```bash
node dist/overwatchai.cjs --version
```

Expected: `0.1.0`

```bash
node dist/overwatchai.cjs --help
```

Expected: Prints `start`, `status`, `logs` commands.

- [ ] **Step 4: Commit**

```bash
git add src/cli/index.ts
git commit -m "feat: CLI entry point (start, status, logs)"
```

---

### Task 10: React UI

**Files:**
- Modify: `src/ui/src/main.tsx`
- Create: `src/ui/src/App.tsx`
- Create: `src/ui/src/components/AgentList.tsx`
- Create: `src/ui/src/components/LogViewer.tsx`
- Create: `src/ui/src/api.ts`

The UI is a minimal monitoring dashboard: agent list on the left, log viewer on the right. WebSocket connection streams live updates.

- [ ] **Step 1: Create `src/ui/src/api.ts`**

Typed wrappers around the REST API.

```typescript
export interface Agent {
  id: string
  name: string
  adapter: string
  status: 'idle' | 'running' | 'stopped' | 'error'
  workdir: string
}

export interface LogEntry {
  id: number
  sessionId: string
  level: 'info' | 'warn' | 'error' | 'debug'
  message: string
  timestamp: string
}

const BASE = '/api'

export const api = {
  agents: {
    list: (): Promise<Agent[]> => fetch(`${BASE}/agents`).then(r => r.json()),
    start: (id: string): Promise<{ sessionId: string }> =>
      fetch(`${BASE}/agents/${id}/start`, { method: 'POST' }).then(r => r.json()),
    stop: (id: string): Promise<void> =>
      fetch(`${BASE}/agents/${id}/stop`, { method: 'POST' }).then(() => {}),
  },
  logs: {
    list: (sessionId: string): Promise<LogEntry[]> =>
      fetch(`${BASE}/logs?sessionId=${sessionId}`).then(r => r.json()),
  },
}
```

- [ ] **Step 2: Create `src/ui/src/components/AgentList.tsx`**

```tsx
import React from 'react'
import type { Agent } from '../api.js'

const STATUS_COLOR: Record<Agent['status'], string> = {
  idle: '#6b7280',
  running: '#16a34a',
  stopped: '#2563eb',
  error: '#dc2626',
}

interface Props {
  agents: Agent[]
  selectedId: string | null
  onSelect: (id: string) => void
  onStart: (id: string) => void
  onStop: (id: string) => void
}

export function AgentList({ agents, selectedId, onSelect, onStart, onStop }: Props) {
  return (
    <div style={{ width: 260, borderRight: '1px solid #e5e7eb', padding: 16 }}>
      <h2 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 600, color: '#111827' }}>Agents</h2>
      {agents.length === 0 && <p style={{ color: '#9ca3af', fontSize: 13 }}>No agents registered.</p>}
      {agents.map(agent => (
        <div
          key={agent.id}
          onClick={() => onSelect(agent.id)}
          style={{
            padding: '10px 12px',
            marginBottom: 6,
            borderRadius: 6,
            cursor: 'pointer',
            background: selectedId === agent.id ? '#f3f4f6' : 'transparent',
            border: '1px solid ' + (selectedId === agent.id ? '#d1d5db' : 'transparent'),
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: STATUS_COLOR[agent.status], flexShrink: 0 }} />
            <span style={{ fontWeight: 500, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {agent.name}
            </span>
          </div>
          <div style={{ marginTop: 4, fontSize: 12, color: '#6b7280' }}>{agent.adapter}</div>
          <div style={{ marginTop: 8, display: 'flex', gap: 6 }}>
            {agent.status !== 'running' && (
              <button
                onClick={e => { e.stopPropagation(); onStart(agent.id) }}
                style={{ fontSize: 11, padding: '2px 8px', borderRadius: 4, border: '1px solid #16a34a', color: '#16a34a', background: 'none', cursor: 'pointer' }}
              >
                Start
              </button>
            )}
            {agent.status === 'running' && (
              <button
                onClick={e => { e.stopPropagation(); onStop(agent.id) }}
                style={{ fontSize: 11, padding: '2px 8px', borderRadius: 4, border: '1px solid #dc2626', color: '#dc2626', background: 'none', cursor: 'pointer' }}
              >
                Stop
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  )
}
```

- [ ] **Step 3: Create `src/ui/src/components/LogViewer.tsx`**

```tsx
import React, { useEffect, useRef } from 'react'
import type { LogEntry } from '../api.js'

const LEVEL_COLOR: Record<LogEntry['level'], string> = {
  info: '#374151',
  debug: '#6b7280',
  warn: '#d97706',
  error: '#dc2626',
}

interface Props {
  logs: LogEntry[]
}

export function LogViewer({ logs }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null)
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [logs])

  return (
    <div style={{ flex: 1, padding: 16, overflowY: 'auto', fontFamily: 'monospace', fontSize: 12, background: '#f9fafb' }}>
      {logs.length === 0 && <p style={{ color: '#9ca3af' }}>No logs yet. Start an agent to see output.</p>}
      {logs.map(log => (
        <div key={log.id} style={{ marginBottom: 2, display: 'flex', gap: 12 }}>
          <span style={{ color: '#9ca3af', flexShrink: 0 }}>{new Date(log.timestamp).toLocaleTimeString()}</span>
          <span style={{ color: LEVEL_COLOR[log.level], flexShrink: 0, width: 40 }}>{log.level}</span>
          <span style={{ color: '#111827', whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>{log.message}</span>
        </div>
      ))}
      <div ref={bottomRef} />
    </div>
  )
}
```

- [ ] **Step 4: Create `src/ui/src/App.tsx`**

```tsx
import React, { useEffect, useState, useCallback } from 'react'
import { AgentList } from './components/AgentList.js'
import { LogViewer } from './components/LogViewer.js'
import { api } from './api.js'
import type { Agent, LogEntry } from './api.js'

export function App() {
  const [agents, setAgents] = useState<Agent[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [activeSession, setActiveSession] = useState<string | null>(null)

  const loadAgents = useCallback(async () => {
    const data = await api.agents.list()
    setAgents(data)
  }, [])

  useEffect(() => {
    loadAgents()
  }, [loadAgents])

  useEffect(() => {
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws'
    const ws = new WebSocket(`${proto}://${window.location.host}/ws`)
    ws.onmessage = (evt) => {
      const event = JSON.parse(evt.data as string)
      if (event.type === 'agent:status') {
        setAgents(prev => prev.map(a => a.id === event.agentId ? { ...a, status: event.status } : a))
      }
      if (event.type === 'agent:log' && event.agentId === selectedId) {
        setLogs(prev => [...prev, { id: Date.now(), sessionId: activeSession ?? '', level: event.level, message: event.message, timestamp: event.timestamp }])
      }
    }
    return () => ws.close()
  }, [selectedId, activeSession])

  const handleSelect = async (id: string) => {
    setSelectedId(id)
    setLogs([])
  }

  const handleStart = async (id: string) => {
    const { sessionId } = await api.agents.start(id)
    setActiveSession(sessionId)
    setSelectedId(id)
    setLogs([])
    await loadAgents()
  }

  const handleStop = async (id: string) => {
    await api.agents.stop(id)
    await loadAgents()
  }

  return (
    <div style={{ display: 'flex', height: '100vh', fontFamily: 'system-ui, sans-serif' }}>
      <AgentList
        agents={agents}
        selectedId={selectedId}
        onSelect={handleSelect}
        onStart={handleStart}
        onStop={handleStop}
      />
      <LogViewer logs={logs} />
    </div>
  )
}
```

- [ ] **Step 5: Update `src/ui/src/main.tsx`**

```tsx
import React from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.js'

createRoot(document.getElementById('root')!).render(<App />)
```

- [ ] **Step 6: Run a full build to verify the UI compiles**

```bash
npm run build
```

Expected: Builds without errors. `dist/ui-dist/index.html` exists.

- [ ] **Step 7: Smoke-test the UI in dev mode**

```bash
# Terminal 1:
npm run dev

# Terminal 2:
npm run dev:ui
```

Open `http://localhost:5173` in a browser. Expected: Overwatch dashboard renders — empty agent list with "No agents registered."

- [ ] **Step 8: Commit**

```bash
git add src/ui/
git commit -m "feat: React monitoring UI (AgentList, LogViewer, WebSocket)"
```

---

### Task 11: Dockerfile

**Files:**
- Create: `Dockerfile`
- Create: `.dockerignore`

- [ ] **Step 1: Create `.dockerignore`**

```
node_modules
dist
ui-dist
.env
*.db
*.db-shm
*.db-wal
.git
```

- [ ] **Step 2: Create `Dockerfile`**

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
CMD ["node", "dist/overwatchai.cjs", "start", "--no-open"]
```

Note: `--no-open` prevents the server from trying to open a browser inside the container.

- [ ] **Step 3: Build the Docker image**

```bash
docker build -t overwatchai:local .
```

Expected: Build completes. All three stages succeed.

- [ ] **Step 4: Run the container and verify the server starts**

```bash
docker run --rm -p 3100:3100 overwatchai:local
```

Expected: Server starts and logs `[overwatch] Server running at http://0.0.0.0:3100`

In another terminal:
```bash
curl http://localhost:3100/api/agents
```

Expected: `[]`

- [ ] **Step 5: Commit**

```bash
git add Dockerfile .dockerignore
git commit -m "feat: Dockerfile (3-stage, SQLite volume at /overwatch-data)"
```

---

### Task 12: Release script

**Files:**
- Create: `scripts/release.sh`

- [ ] **Step 1: Create `scripts/release.sh`**

```bash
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
```

- [ ] **Step 2: Make release script executable**

```bash
git update-index --chmod=+x scripts/release.sh
```

- [ ] **Step 3: Dry-run the release script to verify it works**

```bash
bash scripts/release.sh stable --dry-run
```

Expected:
```
==> Release: stable
  [1/5] Type-checking...
  [2/5] Running tests...
  [3/5] Building...
  [4/5] Version: 0.1.0 → 2026.601.0
  [dry-run] Would publish overwatchai@2026.601.0
Dry run complete.
```

- [ ] **Step 4: Commit**

```bash
git add scripts/release.sh
git commit -m "chore: release script (stable + canary, single npm publish)"
```

---

## Self-Review

**Spec coverage check:**
- ✅ 1 spot — single `package.json`, no workspace packages (Tasks 1–2)
- ✅ 1 install — `npm install` at root (Task 1)
- ✅ 1 publish — `scripts/release.sh` does one `npm publish` (Task 12)
- ✅ Web UI — React dashboard with AgentList + LogViewer (Task 10)
- ✅ Docker — 3-stage Dockerfile with SQLite volume (Task 11)
- ✅ SQLite + Drizzle — schema, client, migrations (Task 3)
- ✅ Adapters (5 built-in) — claude, codex, cursor, gemini, opencode (Task 5)
- ✅ AdapterManager — register, start, stop, statusOf, onLog (Task 4)
- ✅ Express server — routes, auth, UI serving (Tasks 6–7)
- ✅ WebSocket — live agent status + log streaming (Task 8)
- ✅ CLI — start, status, logs commands (Task 9)
- ✅ Build pipeline — Vite + esbuild + copy (Task 2)
- ✅ Release workflow — typecheck → build → publish → tag (Task 12)

**Type consistency:**
- `AppContext` is defined in Task 6 (`context.ts`) and used in Tasks 7, 8, and the test for Task 7 — shape matches throughout
- `Adapter` interface defined in Task 4 (`types.ts`) and implemented in Task 5 — `name`, `start`, `stop`, `status`, `onLog` all consistent
- `LogEntry` used in Task 4 types, Task 5 adapters, Task 8 WebSocket, and Task 10 UI — shape matches (`level`, `message`, `timestamp`)
- `broadcast` added to `AppContext` in Task 8 and back-patched into the Task 7 test — noted inline in Task 8 Step 3
