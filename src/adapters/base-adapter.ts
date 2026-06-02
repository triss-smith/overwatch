import { spawn, type ChildProcess } from 'child_process'
import type { Adapter, AdapterConfig, AdapterStatus, LogEntry } from './types.js'

export abstract class BaseLocalAdapter implements Adapter {
  abstract readonly name: string
  protected abstract spawnCommand(config: AdapterConfig): { cmd: string; args: string[] }

  private _status: AdapterStatus = 'idle'
  private _proc: ChildProcess | null = null
  private _handlers: Array<(entry: LogEntry) => void> = []

  onLog(handler: (entry: LogEntry) => void): void {
    this._handlers.push(handler)
  }

  private _emitLog(entry: LogEntry): void {
    for (const h of this._handlers) h(entry)
  }

  async start(config: AdapterConfig): Promise<void> {
    if (this._proc) throw new Error(`${this.name} is already started`)
    this._status = 'running'
    const { cmd, args } = this.spawnCommand(config)
    this._proc = spawn(cmd, args, {
      cwd: config.workdir,
      env: { ...process.env, ...config.env },
      stdio: ['ignore', 'pipe', 'pipe'],
    })

    // CRITICAL FIX: Handle missing binary — otherwise Node.js throws unhandled error
    this._proc.on('error', (err) => {
      this._status = 'error'
      this._proc = null
      this._emitLog({ level: 'error', message: err.message, timestamp: new Date() })
    })

    this._proc.stdout?.on('data', (d: Buffer) => {
      for (const line of d.toString().split('\n')) {
        const trimmed = line.trimEnd()
        if (trimmed) this._emitLog({ level: 'info', message: trimmed, timestamp: new Date() })
      }
    })

    this._proc.stderr?.on('data', (d: Buffer) => {
      for (const line of d.toString().split('\n')) {
        const trimmed = line.trimEnd()
        if (trimmed) this._emitLog({ level: 'error', message: trimmed, timestamp: new Date() })
      }
    })

    this._proc.on('close', (code) => {
      this._status = code === 0 ? 'stopped' : 'error'
      this._proc = null
      config.onClose?.(code)
    })
  }

  async stop(): Promise<void> {
    if (!this._proc) return
    // CRITICAL FIX: Wait for process to actually terminate before returning
    return new Promise((resolve) => {
      this._proc!.once('close', () => resolve())
      this._proc!.kill('SIGTERM')
    })
  }

  status(): AdapterStatus {
    return this._status
  }
}
