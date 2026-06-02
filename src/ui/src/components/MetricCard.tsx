import React from 'react'

interface Props {
  label: string
  value: number
  color: string
}

export function MetricCard({ label, value, color }: Props) {
  return (
    <div style={{
      background: '#1a1d27',
      border: '1px solid #1f2937',
      borderRadius: 8,
      padding: '14px 16px',
    }}>
      <div style={{ fontSize: 10, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '.5px' }}>
        {label}
      </div>
      <div style={{ fontSize: 28, fontWeight: 700, color, marginTop: 6 }}>
        {value}
      </div>
    </div>
  )
}
