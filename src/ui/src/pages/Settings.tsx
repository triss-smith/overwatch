import React, { useState, useEffect } from 'react'
import { useLinearConfig, useSaveLinearConfig, useTestLinear } from '../hooks/useLinear.js'

export function Settings() {
  const { data: savedConfig } = useLinearConfig()
  const saveConfig = useSaveLinearConfig()
  const testLinear = useTestLinear()

  const [apiKey, setApiKey] = useState('')
  const [teamId, setTeamId] = useState('')
  const [testResult, setTestResult] = useState<string | null>(null)

  useEffect(() => {
    if (savedConfig) setTeamId(savedConfig.teamId)
  }, [savedConfig])

  const handleSave = async () => {
    await saveConfig.mutateAsync({ apiKey: apiKey || undefined, teamId })
    setApiKey('')
    setTestResult(null)
  }

  const handleTest = async () => {
    setTestResult(null)
    try {
      const issues = await testLinear.mutateAsync()
      setTestResult(`✓ Connected — ${issues.length} open issue${issues.length !== 1 ? 's' : ''} found`)
    } catch (err) {
      setTestResult(`✗ ${err instanceof Error ? err.message : 'Connection failed'}`)
    }
  }

  const fieldStyle: React.CSSProperties = {
    width: '100%', padding: '7px 10px', borderRadius: 5,
    border: '1px solid #374151', background: '#111827',
    color: '#f9fafb', fontSize: 12, outline: 'none',
  }
  const labelStyle: React.CSSProperties = {
    fontSize: 10, color: '#6b7280', marginBottom: 5,
    display: 'block', textTransform: 'uppercase', letterSpacing: '.5px',
  }

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 24 }}>
      <h1 style={{ fontSize: 20, fontWeight: 600, color: '#f9fafb', marginBottom: 20 }}>Settings</h1>

      {/* Server info */}
      <div style={{ background: '#1a1d27', border: '1px solid #1f2937', borderRadius: 8, padding: 20, maxWidth: 480, marginBottom: 16 }}>
        <div style={{ fontSize: 10, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.5px', marginBottom: 12 }}>Server</div>
        <div style={{ display: 'flex', gap: 12, color: '#9ca3af', fontSize: 12 }}>
          <span style={{ width: 80, flexShrink: 0 }}>URL</span>
          <code style={{ color: '#e5e7eb', fontFamily: 'monospace' }}>{window.location.origin}</code>
        </div>
        <div style={{ marginTop: 12, fontSize: 12, color: '#6b7280', lineHeight: 1.6 }}>
          Set <code style={{ color: '#a78bfa', fontFamily: 'monospace' }}>BETTER_AUTH_SECRET</code> and{' '}
          <code style={{ color: '#a78bfa', fontFamily: 'monospace' }}>BETTER_AUTH_URL</code>{' '}
          in your <code style={{ color: '#a78bfa', fontFamily: 'monospace' }}>.env</code> file, then restart.
        </div>
      </div>

      {/* Linear */}
      <div style={{ background: '#1a1d27', border: '1px solid #1f2937', borderRadius: 8, padding: 20, maxWidth: 480 }}>
        <div style={{ fontSize: 10, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.5px', marginBottom: 16 }}>Linear</div>

        {savedConfig && (
          <div style={{ fontSize: 11, color: '#22c55e', marginBottom: 12 }}>
            ✓ Connected to team <code style={{ fontFamily: 'monospace' }}>{savedConfig.teamId}</code>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={labelStyle}>API Key</label>
            <input
              type="password"
              value={apiKey}
              onChange={e => setApiKey(e.target.value)}
              placeholder={savedConfig ? '(leave blank to keep existing)' : 'lin_api_...'}
              style={fieldStyle}
            />
          </div>
          <div>
            <label style={labelStyle}>Team ID</label>
            <input
              value={teamId}
              onChange={e => setTeamId(e.target.value)}
              placeholder="your-team-id"
              style={fieldStyle}
            />
          </div>

          {testResult && (
            <div style={{ fontSize: 12, color: testResult.startsWith('✓') ? '#22c55e' : '#ef4444' }}>
              {testResult}
            </div>
          )}

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={handleTest}
              disabled={testLinear.isPending || !teamId || (!apiKey && !savedConfig)}
              style={{ padding: '6px 12px', borderRadius: 5, border: '1px solid #374151', background: 'none', color: '#9ca3af', cursor: 'pointer', fontSize: 11 }}
            >
              {testLinear.isPending ? 'Testing...' : 'Test Connection'}
            </button>
            <button
              onClick={handleSave}
              disabled={saveConfig.isPending || !teamId || (!apiKey && !savedConfig)}
              style={{ padding: '6px 12px', borderRadius: 5, border: 'none', background: '#4f46e5', color: '#fff', cursor: 'pointer', fontSize: 11 }}
            >
              {saveConfig.isPending ? 'Saving...' : 'Save'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
