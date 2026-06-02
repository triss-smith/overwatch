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
  // broadcast is populated by setupWebSocket after server starts
  return { db, adapters, broadcast: () => {} }
}
