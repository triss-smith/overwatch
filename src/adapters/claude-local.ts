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
