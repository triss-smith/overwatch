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
    if (this.running.has(agentId)) {
      throw new Error(`Agent ${agentId} is already running`)
    }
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
    if (!adapter) return
    await adapter.stop()
    this.running.delete(agentId)
  }

  statusOf(agentId: string): AdapterStatus {
    return this.running.get(agentId)?.status() ?? 'idle'
  }

  onLog(handler: GlobalLogHandler): void {
    this.logHandlers.push(handler)
  }
}
