import React from 'react'
import { ActivityFeed } from '../components/ActivityFeed.js'

export function Activity() {
  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 24 }}>
      <h1 style={{ fontSize: 20, fontWeight: 600, color: '#f9fafb', marginBottom: 20 }}>Activity</h1>
      <div style={{ background: '#1a1d27', border: '1px solid #1f2937', borderRadius: 8, padding: 16 }}>
        <ActivityFeed limit={200} />
      </div>
    </div>
  )
}
