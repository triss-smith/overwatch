import type { AdapterConfig } from './types.js'
import { BaseLocalAdapter } from './base-adapter.js'

export class OpenCodeLocalAdapter extends BaseLocalAdapter {
  readonly name = 'opencode-local'
  protected spawnCommand(_config: AdapterConfig) {
    return { cmd: 'opencode', args: [] }
  }
}
