import type { AdapterConfig } from './types.js'
import { BaseLocalAdapter } from './base-adapter.js'

export class GeminiLocalAdapter extends BaseLocalAdapter {
  readonly name = 'gemini-local'
  protected spawnCommand(_config: AdapterConfig) {
    return { cmd: 'npx', args: ['@google/gemini-cli'] }
  }
}
