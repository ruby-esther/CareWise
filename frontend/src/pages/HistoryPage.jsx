import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import api from '../utils/api'

export default function HistoryPage() {
  const { logout, user } = useAuth()
  const navigate = useNavigate()
  const [sessions, setSessions] = useState([])
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState(null)

  useEffect(() => {
    api.get('/session/list')
      .then(r => setSessions(r.data.sessions || []))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  async function deleteSession(id) {
    await api.delete(`/session/${id}`)
    setSessions(prev => prev.filter(s => s.id !== id))
  }

  const card = {
    background: 'var(--bg-surface)', border: '1px solid var(--border)',
    borderRadius: 'var(--r-lg)', marginBottom: 12, overflow: 'hidden',
    transition: 'border-color var(--t-fast)'
  }
  const header = {
    display: 'flex', alignItems: 'center', gap: 12,
    padding: '14px 18px', cursor: 'pointer'
  }

  return (
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', position: 'relative', zIndex: 1 }}>
      {/* Topbar */}
      <div style={{
        height: 56, display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 24px', borderBottom: '1px solid var(--border)',
        background: 'var(--bg-surface)', flexShrink: 0
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <button onClick={() => navigate('/chat')} style={{
            background: 'none', border: 'none', color: 'var(--text-secondary)',
            cursor: 'pointer', fontSize: 18, display: 'flex', alignItems: 'center', gap: 6
          }}>
            ← <span style={{ fontSize: 13, fontFamily: 'var(--font-body)' }}>Back to chat</span>
          </button>
          <span style={{ color: 'var(--border)', fontSize: 18 }}>|</span>
          <span style={{ fontSize: 14, fontWeight: 500 }}>Session History</span>
        </div>
        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{user?.email}</span>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: 24, maxWidth: 720, width: '100%', margin: '0 auto' }}>
        {loading ? (
          <div style={{ textAlign: 'center', marginTop: 60, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 13 }}>
            loading…
          </div>
        ) : sessions.length === 0 ? (
          <div style={{ textAlign: 'center', marginTop: 80 }}>
            <div style={{ fontSize: 32, marginBottom: 12 }}>📋</div>
            <div style={{ color: 'var(--text-secondary)', fontSize: 14 }}>No sessions yet</div>
            <button onClick={() => navigate('/chat')} style={{
              marginTop: 16, background: 'var(--accent)', color: '#0a0d0f',
              border: 'none', borderRadius: 8, padding: '8px 20px',
              fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'var(--font-body)'
            }}>
              Start first session
            </button>
          </div>
        ) : (
          <>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', marginBottom: 16 }}>
              {sessions.length} session{sessions.length !== 1 ? 's' : ''} recorded
            </div>
            {sessions.map(s => (
              <div key={s.id} style={{ ...card, ...(expanded === s.id ? { borderColor: 'var(--border-active)' } : {}) }}>
                <div style={header} onClick={() => setExpanded(expanded === s.id ? null : s.id)}>
                  {/* Status dot */}
                  <div style={{
                    width: 8, height: 8, borderRadius: '50%', flexShrink: 0,
                    background: s.status === 'completed' ? 'var(--accent)' : 'var(--warn)'
                  }} />

                  {/* Condition / symptoms */}
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 2 }}>
                      {s.prediction?.condition || (s.symptoms?.slice(0, 3).join(', ') || 'Incomplete session')}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                      {new Date(s.updatedAt).toLocaleString()} · {s.turnCount} turn{s.turnCount !== 1 ? 's' : ''}
                      {s.status === 'completed' && ' · completed'}
                    </div>
                  </div>

                  {/* Confidence badge */}
                  {s.prediction?.confidence != null && (
                    <div style={{
                      background: 'var(--accent-subtle)', border: '1px solid var(--border-active)',
                      borderRadius: 8, padding: '3px 10px',
                      fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--accent)'
                    }}>
                      {Math.round(s.prediction.confidence * 100)}%
                    </div>
                  )}

                  <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                    {expanded === s.id ? '▲' : '▼'}
                  </span>
                </div>

                {/* Expanded detail */}
                {expanded === s.id && (
                  <div style={{ borderTop: '1px solid var(--border)', padding: '14px 18px' }}>
                    {s.symptoms?.length > 0 && (
                      <div style={{ marginBottom: 14 }}>
                        <div style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8 }}>
                          Symptoms
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          {s.symptoms.map(sym => (
                            <span key={sym} style={{
                              background: 'var(--accent-subtle)', border: '1px solid rgba(0,229,160,0.2)',
                              color: 'var(--accent)', borderRadius: 20, padding: '2px 10px',
                              fontSize: 11, fontFamily: 'var(--font-mono)'
                            }}>
                              {sym}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
                      <button onClick={() => navigate('/chat')} style={{
                        background: 'var(--bg-elevated)', color: 'var(--text-secondary)',
                        border: '1px solid var(--border)', borderRadius: 8,
                        padding: '6px 14px', fontSize: 12, cursor: 'pointer',
                        fontFamily: 'var(--font-body)'
                      }}>
                        View in chat
                      </button>
                      <button onClick={() => deleteSession(s.id)} style={{
                        background: 'var(--danger-dim)', color: 'var(--danger)',
                        border: '1px solid rgba(255,95,109,0.2)', borderRadius: 8,
                        padding: '6px 14px', fontSize: 12, cursor: 'pointer',
                        fontFamily: 'var(--font-body)'
                      }}>
                        Delete
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  )
}
