import { useState, useCallback, useEffect } from 'react'

let _push = null

export function useToast() {
  const push = useCallback((message, type = 'info', duration = 3500) => {
    _push?.({ message, type, id: Date.now(), duration })
  }, [])
  return { toast: push }
}

export function ToastContainer() {
  const [toasts, setToasts] = useState([])

  useEffect(() => {
    _push = ({ message, type, id, duration }) => {
      setToasts(prev => [...prev, { message, type, id }])
      setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), duration)
    }
    return () => { _push = null }
  }, [])

  const colors = {
    info:    { bg: 'var(--bg-overlay)',   border: 'var(--border)',         text: 'var(--text-primary)' },
    success: { bg: '#0a1f16',             border: 'rgba(0,229,160,0.25)',  text: 'var(--accent)' },
    warning: { bg: '#1f1a0a',             border: 'rgba(245,200,66,0.25)', text: '#f5c842' },
    error:   { bg: '#1f0a0a',             border: 'rgba(255,95,109,0.25)', text: '#ff5f6d' },
  }

  if (!toasts.length) return null

  return (
    <div style={{
      position: 'absolute', bottom: 80, left: '50%',
      transform: 'translateX(-50%)',
      display: 'flex', flexDirection: 'column', gap: 8,
      zIndex: 100, pointerEvents: 'none', minWidth: 260
    }}>
      {toasts.map(t => {
        const c = colors[t.type] || colors.info
        return (
          <div key={t.id} style={{
            background: c.bg, border: `1px solid ${c.border}`,
            borderRadius: 10, padding: '10px 16px',
            fontSize: 13, color: c.text,
            animation: 'slideUp .2s ease',
            boxShadow: '0 4px 24px rgba(0,0,0,0.4)'
          }}>
            {t.message}
          </div>
        )
      })}
      <style>{`@keyframes slideUp{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}`}</style>
    </div>
  )
}
