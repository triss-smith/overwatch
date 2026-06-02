import { Command } from 'commander'
import { readFileSync } from 'fs'
import { join, resolve, dirname } from 'path'
import { fileURLToPath } from 'url'
import open from 'open'

// In CJS bundles, __dirname points to the dist folder. We need to go up to the root.
const __dir = typeof __dirname !== 'undefined' ? resolve(__dirname, '..') : dirname(dirname(fileURLToPath(import.meta.url)))

const pkg = JSON.parse(readFileSync(join(__dir, 'package.json'), 'utf8')) as { version: string }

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
    try {
      const res = await fetch(`http://localhost:${opts.port}/api/agents`)
      if (!res.ok) { console.error('Could not reach overwatch server. Is it running?'); process.exit(1) }
      const agentList = await res.json() as Array<{ id: string; name: string; adapter: string; status: string }>
      if (agentList.length === 0) { console.log('No agents registered.'); return }
      for (const a of agentList) {
        console.log(`  ${a.name} (${a.adapter}) — ${a.status}`)
      }
    } catch {
      console.error('Could not reach overwatch server. Is it running?')
      process.exit(1)
    }
  })

program
  .command('logs')
  .description('Tail logs for a session')
  .requiredOption('-s, --session <id>', 'Session ID to tail')
  .option('-p, --port <port>', 'Server port', '3100')
  .action(async (opts) => {
    try {
      const res = await fetch(`http://localhost:${opts.port}/api/logs?sessionId=${opts.session}`)
      if (!res.ok) { console.error('Could not reach overwatch server.'); process.exit(1) }
      const entries = await res.json() as Array<{ level: string; message: string; timestamp: string }>
      for (const e of entries.reverse()) {
        console.log(`[${e.level}] ${e.timestamp}  ${e.message}`)
      }
    } catch {
      console.error('Could not reach overwatch server.')
      process.exit(1)
    }
  })

program.parse()
