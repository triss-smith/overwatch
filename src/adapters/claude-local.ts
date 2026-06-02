import type { AdapterConfig } from './types.js'
import { BaseLocalAdapter } from './base-adapter.js'

export class ClaudeLocalAdapter extends BaseLocalAdapter {
  readonly name = 'claude-local'
  protected spawnCommand(_config: AdapterConfig) {
    return { cmd: 'claude', args: ['--print', '--output-format', 'stream-json'] }
  }
}
