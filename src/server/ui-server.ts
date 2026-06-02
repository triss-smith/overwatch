import { existsSync } from 'fs'
import { join, dirname } from 'path'
import express, { type Express } from 'express'

export function resolveUiDistPath(): string {
  // When running as the CJS bundle (node dist/overwatchai.cjs),
  // process.argv[1] is the bundle itself, so dirname is dist/
  const scriptDir = dirname(process.argv[1] ?? '')
  const candidates = [
    join(scriptDir, 'ui-dist'),            // production: dist/ui-dist/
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
  app.get(['/', '/*path'], (_req, res) => res.sendFile(join(uiPath, 'index.html')))
}
