import { describe, it, expect, vi } from 'vitest'
import { fetchLinearIssues } from './client.js'

describe('fetchLinearIssues', () => {
  it('returns mapped issues on success', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          issues: {
            nodes: [{
              id: 'id1',
              identifier: 'PROJ-1',
              title: 'Fix auth bug',
              description: 'Users get logged out',
              url: 'https://linear.app/team/PROJ/issue/PROJ-1',
              state: { name: 'Todo' },
            }],
          },
        },
      }),
    }))
    const issues = await fetchLinearIssues('lin_api_key', 'team1')
    expect(issues).toHaveLength(1)
    expect(issues[0]).toEqual({
      id: 'id1',
      identifier: 'PROJ-1',
      title: 'Fix auth bug',
      description: 'Users get logged out',
      status: 'Todo',
      url: 'https://linear.app/team/PROJ/issue/PROJ-1',
    })
    vi.unstubAllGlobals()
  })

  it('throws on non-ok HTTP response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401 }))
    await expect(fetchLinearIssues('bad', 'team')).rejects.toThrow('Linear API error: 401')
    vi.unstubAllGlobals()
  })

  it('throws on GraphQL errors in response body', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ errors: [{ message: 'Not authorized' }] }),
    }))
    await expect(fetchLinearIssues('key', 'team')).rejects.toThrow('Linear GraphQL error')
    vi.unstubAllGlobals()
  })

  it('returns empty array when no issues', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ data: { issues: { nodes: [] } } }),
    }))
    const issues = await fetchLinearIssues('key', 'team')
    expect(issues).toEqual([])
    vi.unstubAllGlobals()
  })
})
