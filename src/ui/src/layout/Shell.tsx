import React from 'react'
import { Outlet, NavLink } from 'react-router-dom'
import { WebSocketProvider } from '../hooks/useWebSocket.js'

function NavIcon({ to, title, children }: { to: string; title: string; children: React.ReactNode }) {
  return (
    <NavLink
      to={to}
      title={title}
      style={({ isActive }) => ({
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        width: 36, height: 36, borderRadius: 8, textDecoration: 'none',
        background: isActive ? '#6366f1' : 'transparent',
        color: isActive ? '#fff' : '#6b7280',
        fontSize: 18, flexShrink: 0,
        transition: 'background .12s',
      })}
    >
      {children}
    </NavLink>
  )
}

export function Shell() {
  return (
    <WebSocketProvider>
      <div style={{ display: 'flex', height: '100vh', background: '#0f1117', overflow: 'hidden' }}>
        {/* Icon sidebar */}
        <aside style={{
          width: 52, background: '#111827', display: 'flex', flexDirection: 'column',
          alignItems: 'center', padding: '12px 0', gap: 4,
          borderRight: '1px solid #1f2937', flexShrink: 0,
        }}>
          <div style={{
            width: 32, height: 32, background: '#6366f1', borderRadius: 8,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            marginBottom: 12, fontSize: 16, color: '#fff', fontWeight: 700, userSelect: 'none',
          }}>
            ⬡
          </div>
          <NavIcon to="/dashboard" title="Dashboard">⊞</NavIcon>
          <NavIcon to="/agents" title="Agents">◉</NavIcon>
          <NavIcon to="/activity" title="Activity">≡</NavIcon>
          <div style={{ flex: 1 }} />
          <NavIcon to="/settings" title="Settings">⚙</NavIcon>
        </aside>

        {/* Page content — overflow:hidden so each page controls its own scrolling */}
        <main style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <Outlet />
        </main>
      </div>
    </WebSocketProvider>
  )
}
