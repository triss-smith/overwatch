export type AdapterStatus = 'idle' | 'running' | 'stopped' | 'error'

export interface AdapterConfig {
  agentId: string
  sessionId: string
  workdir: string
  env?: Record<string, string>
  onClose?: (exitCode: number | null) => void  // called when subprocess exits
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
