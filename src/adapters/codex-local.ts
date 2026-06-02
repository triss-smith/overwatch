import type { AdapterConfig } from './types.js'
import { BaseLocalAdapter } from './base-adapter.js'

export class CodexLocalAdapter extends BaseLocalAdapter {
  readonly name = 'codex-local'
  protected spawnCommand(_config: AdapterConfig) {
    return { cmd: 'npx', args: ['@openai/codex'] }
  }
}
