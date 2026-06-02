import type { AdapterConfig } from './types.js'
import { BaseLocalAdapter } from './base-adapter.js'

export class CursorLocalAdapter extends BaseLocalAdapter {
  readonly name = 'cursor-local'
  protected spawnCommand(_config: AdapterConfig) {
    return { cmd: 'cursor', args: ['--headless'] }
  }
}
