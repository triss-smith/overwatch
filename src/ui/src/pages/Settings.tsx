import React from 'react'

export function Settings() {
  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 24 }}>
      <h1 style={{ fontSize: 20, fontWeight: 600, color: '#f9fafb', marginBottom: 20 }}>Settings</h1>
      <div style={{ background: '#1a1d27', border: '1px solid #1f2937', borderRadius: 8, padding: 20, maxWidth: 480 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, fontSize: 13 }}>
          <div>
            <div style={{ fontSize: 10, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.5px', marginBottom: 8 }}>Server</div>
            <div style={{ display: 'flex', gap: 12, color: '#9ca3af' }}>
              <span style={{ width: 80, flexShrink: 0 }}>URL</span>
              <code style={{ color: '#e5e7eb', fontFamily: 'monospace' }}>{window.location.origin}</code>
            </div>
          </div>
          <div style={{ borderTop: '1px solid #1f2937', paddingTop: 16 }}>
            <div style={{ fontSize: 10, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.5px', marginBottom: 8 }}>Auth</div>
            <div style={{ fontSize: 12, color: '#6b7280', lineHeight: 1.6 }}>
              Set <code style={{ color: '#a78bfa', fontFamily: 'monospace' }}>BETTER_AUTH_SECRET</code> and{' '}
              <code style={{ color: '#a78bfa', fontFamily: 'monospace' }}>BETTER_AUTH_URL</code>{' '}
              in your environment or <code style={{ color: '#a78bfa', fontFamily: 'monospace' }}>.env</code> file, then restart the server.
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
