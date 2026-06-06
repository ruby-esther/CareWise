import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useVoiceInput } from '../hooks/useVoiceInput'
import api from '../utils/api'
import ShapChart from '../components/ShapChart'
import SymptomTags from '../components/SymptomTags'

/* ── Styles ─────────────────────────────────────────────────────────────── */
const S = {
  root: {
    display: 'flex', height: '100vh', overflow: 'hidden',
    position: 'relative', zIndex: 1
  },
  /* Sidebar */
  sidebar: {
    width: 240, flexShrink: 0,
    background: 'var(--bg-surface)',
    borderRight: '1px solid var(--border)',
    display: 'flex', flexDirection: 'column',
    padding: '20px 0'
  },
  sidebarLogo: {
    display: 'flex', alignItems: 'center', gap: 10,
    padding: '0 20px 20px',
    borderBottom: '1px solid var(--border)'
  },
  mark: {
    width: 28, height: 28, borderRadius: 7,
    background: 'var(--accent)', display: 'flex',
    alignItems: 'center', justifyContent: 'center',
    fontWeight: 700, fontSize: 14, color: '#0a0d0f', flexShrink: 0
  },
  logoTitle: { fontSize: 15, fontWeight: 600, letterSpacing: '-0.02em' },
  sidebarNav: { flex: 1, padding: '16px 12px', display: 'flex', flexDirection: 'column', gap: 4 },
  navBtn: {
    display: 'flex', alignItems: 'center', gap: 10,
    padding: '8px 10px', borderRadius: 8, border: 'none',
    background: 'transparent', color: 'var(--text-secondary)',
    fontSize: 13, cursor: 'pointer', width: '100%', textAlign: 'left',
    fontFamily: 'var(--font-body)', transition: 'all var(--t-fast)'
  },
  navBtnActive: {
    background: 'var(--accent-subtle)', color: 'var(--accent)',
    border: '1px solid rgba(0,229,160,0.15)'
  },
  sessionList: {
    padding: '8px 12px', flex: 1, overflowY: 'auto'
  },
  sessionItem: {
    padding: '8px 10px', borderRadius: 8, cursor: 'pointer',
    marginBottom: 4, border: '1px solid transparent',
    transition: 'all var(--t-fast)'
  },
  sessionItemActive: {
    background: 'var(--bg-elevated)', border: '1px solid var(--border)'
  },
  sidebarFooter: {
    padding: '16px 12px', borderTop: '1px solid var(--border)'
  },
  /* Main chat area */
  main: { flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' },
  topbar: {
    height: 56, display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '0 24px', borderBottom: '1px solid var(--border)',
    background: 'var(--bg-surface)', flexShrink: 0
  },
  statusDot: {
    width: 7, height: 7, borderRadius: '50%', marginRight: 6, flexShrink: 0
  },
  contentArea: { flex: 1, display: 'flex', overflow: 'hidden' },
  /* Messages */
  messageThread: {
    flex: 1, overflowY: 'auto', padding: '24px 24px 0'
  },
  /* Right panel — SHAP */
  rightPanel: {
    width: 340, flexShrink: 0, overflowY: 'auto',
    borderLeft: '1px solid var(--border)',
    padding: 20, background: 'var(--bg-surface)'
  },
  /* Input bar */
  inputBar: {
    padding: '16px 24px', borderTop: '1px solid var(--border)',
    background: 'var(--bg-surface)', flexShrink: 0
  },
  inputRow: {
    display: 'flex', gap: 10, alignItems: 'flex-end'
  },
  textarea: {
    flex: 1, background: 'var(--bg-elevated)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--r-md)', color: 'var(--text-primary)',
    padding: '10px 14px', fontSize: 14,
    fontFamily: 'var(--font-body)', resize: 'none',
    outline: 'none', lineHeight: 1.5, minHeight: 44, maxHeight: 120,
    transition: 'border var(--t-fast)'
  },
  iconBtn: {
    width: 44, height: 44, borderRadius: 'var(--r-md)',
    border: '1px solid var(--border)', background: 'var(--bg-elevated)',
    color: 'var(--text-secondary)', cursor: 'pointer', flexShrink: 0,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 18, transition: 'all var(--t-fast)'
  },
  sendBtn: {
    width: 44, height: 44, borderRadius: 'var(--r-md)',
    border: 'none', background: 'var(--accent)',
    color: '#0a0d0f', cursor: 'pointer', flexShrink: 0,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 18, fontWeight: 700, transition: 'opacity var(--t-fast)'
  },
  /* Message bubbles */
  msgWrap: { marginBottom: 20 },
  msgUser: {
    display: 'flex', justifyContent: 'flex-end', marginBottom: 4
  },
  msgAssistant: {
    display: 'flex', justifyContent: 'flex-start', gap: 10, marginBottom: 4
  },
  bubbleUser: {
    maxWidth: '72%', background: 'var(--bg-overlay)',
    border: '1px solid var(--border)',
    borderRadius: '14px 14px 4px 14px',
    padding: '10px 14px', fontSize: 14, lineHeight: 1.6,
    color: 'var(--text-primary)'
  },
  bubbleAssistant: {
    maxWidth: '80%', background: 'var(--bg-elevated)',
    border: '1px solid var(--border)',
    borderRadius: '4px 14px 14px 14px',
    padding: '10px 14px', fontSize: 14, lineHeight: 1.6,
    color: 'var(--text-primary)'
  },
  avatar: {
    width: 28, height: 28, borderRadius: 8, flexShrink: 0, marginTop: 2,
    background: 'var(--accent)', display: 'flex', alignItems: 'center',
    justifyContent: 'center', fontSize: 12, fontWeight: 700, color: '#0a0d0f'
  },
  fallbackBadge: {
    display: 'inline-flex', alignItems: 'center', gap: 4,
    background: 'rgba(245,200,66,0.1)', border: '1px solid rgba(245,200,66,0.2)',
    borderRadius: 12, padding: '2px 8px', fontSize: 10,
    color: 'var(--warn)', fontFamily: 'var(--font-mono)',
    marginTop: 6
  },
  ts: {
    fontSize: 10, color: 'var(--text-muted)', marginTop: 3,
    fontFamily: 'var(--font-mono)'
  },
  typing: {
    display: 'flex', gap: 4, padding: '10px 14px',
    background: 'var(--bg-elevated)', border: '1px solid var(--border)',
    borderRadius: '4px 14px 14px 14px', width: 60
  },
  dot: {
    width: 6, height: 6, borderRadius: '50%',
    background: 'var(--text-muted)', animation: 'bounce 1.2s infinite'
  }
}

/* ── Helpers ─────────────────────────────────────────────────────────────── */
function formatTime(iso) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

/* ── Typing indicator ────────────────────────────────────────────────────── */
function TypingIndicator() {
  return (
    <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
      <div style={S.avatar}>C</div>
      <div style={S.typing}>
        {[0, 0.2, 0.4].map((d, i) => (
          <div key={i} style={{ ...S.dot, animationDelay: `${d}s` }} />
        ))}
      </div>
      <style>{`
        @keyframes bounce {
          0%,80%,100%{transform:translateY(0)}
          40%{transform:translateY(-5px)}
        }
      `}</style>
    </div>
  )
}

/* ── Message bubble ──────────────────────────────────────────────────────── */
function Message({ turn }) {
  const isUser = turn.role === 'user'
  if (isUser) {
    return (
      <div style={S.msgUser}>
        <div>
          <div style={S.bubbleUser}>{turn.content}</div>
          <div style={{ ...S.ts, textAlign: 'right' }}>{formatTime(turn.timestamp)}</div>
        </div>
      </div>
    )
  }
  return (
    <div style={S.msgAssistant}>
      <div style={S.avatar}>C</div>
      <div style={{ maxWidth: '80%' }}>
        <div style={S.bubbleAssistant}>
          {turn.content.split('\n\n').map((para, i) => (
            <p key={i} style={{ marginBottom: i < turn.content.split('\n\n').length - 1 ? 8 : 0 }}>
              {para.replace(/\*\*(.*?)\*\*/g, '$1')}
            </p>
          ))}
        </div>
        {turn.llmSource === 'fallback' && (
          <div style={S.fallbackBadge}>⚡ structured fallback</div>
        )}
        <div style={S.ts}>{formatTime(turn.timestamp)}</div>
      </div>
    </div>
  )
}

/* ── Main Component ──────────────────────────────────────────────────────── */
export default function ChatPage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [sessionId, setSessionId] = useState(null)
  const [session, setSession] = useState(null)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [latestStructured, setLatestStructured] = useState(null)
  const [pastSessions, setPastSessions] = useState([])
  const [aiStatus, setAiStatus] = useState('connecting')
  const threadRef = useRef(null)
  const textareaRef = useRef(null)

  /* Voice input */
  const { listening, supported: voiceSupported, startListening, stopListening } = useVoiceInput({
    onResult: (t) => setInput(t)
  })

  /* Auto-scroll */
  useEffect(() => {
    if (threadRef.current) {
      threadRef.current.scrollTop = threadRef.current.scrollHeight
    }
  }, [messages, sending])

  /* Check AI service health */
  useEffect(() => {
    api.get('/health')
      .then(() => setAiStatus('online'))
      .catch(() => setAiStatus('degraded'))
  }, [])

  /* Load past sessions */
  useEffect(() => {
    api.get('/chat/sessions').then(r => setPastSessions(r.data)).catch(() => {})
  }, [])

  /* Start a new session */
  async function startSession() {
    try {
      const { data } = await api.post('/chat/start')
      setSessionId(data.sessionId)
      setMessages([{
        role: 'assistant',
        content: data.message,
        timestamp: new Date().toISOString()
      }])
      setSession(null)
      setLatestStructured(null)
    } catch (err) {
      console.error('Failed to start session', err)
    }
  }

  /* Load existing session */
  async function loadSession(id) {
    try {
      const { data } = await api.get(`/chat/session/${id}`)
      setSessionId(id)
      setSession(data)
      setMessages(data.history || [])
      if (data.prediction && data.explanation) {
        setLatestStructured({ prediction: data.prediction, explanation: data.explanation })
      }
    } catch (err) {
      console.error('Failed to load session', err)
    }
  }

  /* Auto-start on mount */
  useEffect(() => { startSession() }, [])

  /* Auto-resize textarea */
  function handleInputChange(e) {
    setInput(e.target.value)
    e.target.style.height = 'auto'
    e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px'
  }

  /* Send message */
  const sendMessage = useCallback(async (text) => {
    const msg = text || input
    if (!msg.trim() || !sessionId || sending) return
    setInput('')
    if (textareaRef.current) textareaRef.current.style.height = '44px'

    const userMsg = { role: 'user', content: msg, timestamp: new Date().toISOString() }
    setMessages(prev => [...prev, userMsg])
    setSending(true)

    try {
      const { data } = await api.post('/chat/message', { sessionId, text: msg })

      const asstMsg = {
        role: 'assistant',
        content: data.message,
        timestamp: new Date().toISOString(),
        llmSource: data.llmSource,
        action: data.action
      }
      setMessages(prev => [...prev, asstMsg])

      if (data.structured?.prediction) {
        setLatestStructured({
          prediction: data.structured.prediction,
          explanation: data.structured.explanation,
          symptoms: data.structured.symptoms
        })
      }

      if (data.session) setSession(data.session)
      if (data.action === 'end') {
        api.get('/chat/sessions').then(r => setPastSessions(r.data)).catch(() => {})
      }
    } catch (err) {
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: `Error: ${err.message}. Please try again.`,
        timestamp: new Date().toISOString()
      }])
    } finally {
      setSending(false)
    }
  }, [input, sessionId, sending])

  /* Keyboard submit */
  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  const sessionComplete = session?.status === 'completed'
  const currentSymptoms = session?.symptoms || []
  const negatedSymptoms = session?.negatedSymptoms || []

  const statusColor = aiStatus === 'online' ? 'var(--accent)' : aiStatus === 'degraded' ? 'var(--warn)' : 'var(--text-muted)'

  return (
    <div style={S.root}>
      {/* ── Sidebar ── */}
      <aside style={S.sidebar}>
        <div style={S.sidebarLogo}>
          <div style={S.mark}>C</div>
          <div>
            <div style={S.logoTitle}>CareWise</div>
          </div>
        </div>

        <div style={S.sidebarNav}>
          <button style={{ ...S.navBtn, ...S.navBtnActive }}>
            <span>💬</span> Chat
          </button>
          <button style={S.navBtn} onClick={() => navigate('/history')}>
            <span>📋</span> History
          </button>
          <button style={{ ...S.navBtn, marginTop: 4 }} onClick={startSession}>
            <span>＋</span> New session
          </button>
        </div>

        {/* Past sessions */}
        {pastSessions.length > 0 && (
          <div style={{ padding: '0 12px', flex: 1, overflowY: 'auto' }}>
            <div style={{
              fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)',
              textTransform: 'uppercase', letterSpacing: '0.08em', padding: '0 4px', marginBottom: 8
            }}>
              Recent
            </div>
            {pastSessions.slice(0, 8).map(s => (
              <div key={s.id}
                style={{
                  ...S.sessionItem,
                  ...(s.id === sessionId ? S.sessionItemActive : {})
                }}
                onClick={() => loadSession(s.id)}
              >
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {s.prediction?.condition || (s.symptoms?.slice(0, 2).join(', ') || 'New session')}
                </div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                  {new Date(s.updatedAt).toLocaleDateString()}
                  {s.status === 'completed' && ' · done'}
                </div>
              </div>
            ))}
          </div>
        )}

        <div style={S.sidebarFooter}>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 10, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {user?.email}
          </div>
          <button onClick={logout} style={{
            ...S.navBtn, color: 'var(--danger)', padding: '6px 10px'
          }}>
            <span>→</span> Sign out
          </button>
        </div>
      </aside>

      {/* ── Main ── */}
      <main style={S.main}>
        {/* Topbar */}
        <div style={S.topbar}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <div style={{ ...S.statusDot, background: statusColor }} />
              <span style={{ fontSize: 13, color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
                {aiStatus}
              </span>
            </div>
            {currentSymptoms.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                  symptoms:
                </span>
                <span style={{
                  background: 'var(--accent-subtle)', color: 'var(--accent)',
                  borderRadius: 12, padding: '1px 8px', fontSize: 11,
                  fontFamily: 'var(--font-mono)', border: '1px solid rgba(0,229,160,0.2)'
                }}>
                  {currentSymptoms.length}
                </span>
              </div>
            )}
            {sessionComplete && (
              <span style={{
                background: 'rgba(0,229,160,0.1)', color: 'var(--accent)',
                border: '1px solid var(--border-active)',
                borderRadius: 12, padding: '2px 10px', fontSize: 11,
                fontFamily: 'var(--font-mono)'
              }}>
                ✓ completed
              </span>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {sessionComplete && (
              <button onClick={startSession} style={{
                background: 'var(--accent)', color: '#0a0d0f',
                border: 'none', borderRadius: 8, padding: '6px 14px',
                fontSize: 12, fontWeight: 600, cursor: 'pointer',
                fontFamily: 'var(--font-body)'
              }}>
                New session
              </button>
            )}
          </div>
        </div>

        <div style={S.contentArea}>
          {/* Messages */}
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <div ref={threadRef} style={S.messageThread}>
              {/* Symptom tags pinned at top */}
              {currentSymptoms.length > 0 && (
                <div style={{
                  background: 'var(--bg-elevated)', border: '1px solid var(--border)',
                  borderRadius: 'var(--r-md)', padding: '10px 14px', marginBottom: 20
                }}>
                  <div style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 6 }}>
                    Symptoms recorded
                  </div>
                  <SymptomTags symptoms={currentSymptoms} negated={negatedSymptoms} />
                </div>
              )}

              {messages.map((m, i) => (
                <div key={i} style={S.msgWrap}>
                  <Message turn={m} />
                </div>
              ))}
              {sending && <TypingIndicator />}
              <div style={{ height: 24 }} />
            </div>

            {/* Input bar */}
            <div style={S.inputBar}>
              {listening && (
                <div style={{
                  fontSize: 11, color: 'var(--danger)', fontFamily: 'var(--font-mono)',
                  marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6
                }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--danger)', display: 'inline-block', animation: 'pulse 1s infinite' }} />
                  Listening…
                </div>
              )}
              <div style={S.inputRow}>
                {voiceSupported && (
                  <button
                    style={{ ...S.iconBtn, ...(listening ? { borderColor: 'var(--danger)', color: 'var(--danger)' } : {}) }}
                    onClick={listening ? stopListening : startListening}
                    title={listening ? 'Stop recording' : 'Voice input'}
                  >
                    🎤
                  </button>
                )}
                <textarea
                  ref={textareaRef}
                  style={{ ...S.textarea, ...(sessionComplete ? { opacity: 0.5, cursor: 'not-allowed' } : {}) }}
                  value={input}
                  onChange={handleInputChange}
                  onKeyDown={handleKeyDown}
                  onFocus={e => e.target.style.borderColor = 'var(--border-active)'}
                  onBlur={e => e.target.style.borderColor = 'var(--border)'}
                  placeholder={sessionComplete ? 'Session complete — start a new one' : 'Describe your symptoms… (Enter to send, Shift+Enter for new line)'}
                  disabled={sessionComplete || sending}
                  rows={1}
                />
                <button
                  style={{ ...S.sendBtn, opacity: (!input.trim() || sending || sessionComplete) ? 0.4 : 1 }}
                  onClick={() => sendMessage()}
                  disabled={!input.trim() || sending || sessionComplete}
                  title="Send"
                >
                  ↑
                </button>
              </div>
              <div style={{ marginTop: 8, fontSize: 11, color: 'var(--text-muted)', textAlign: 'center' }}>
                AI assessment only · not a substitute for professional medical advice
              </div>
            </div>
          </div>

          {/* Right panel — SHAP */}
          <div style={S.rightPanel}>
            {latestStructured ? (
              <>
                <div style={{
                  fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)',
                  textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 16
                }}>
                  Assessment
                </div>
                <ShapChart
                  explanation={latestStructured.explanation}
                  prediction={latestStructured.prediction}
                />
              </>
            ) : (
              <div style={{ textAlign: 'center', marginTop: 60 }}>
                <div style={{
                  width: 48, height: 48, borderRadius: 12, background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)', display: 'flex', alignItems: 'center',
                  justifyContent: 'center', fontSize: 22, margin: '0 auto 14px'
                }}>
                  📊
                </div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  Assessment results and SHAP explanations will appear here once enough symptoms are reported.
                </div>
                <div style={{
                  marginTop: 20, background: 'var(--bg-elevated)',
                  border: '1px solid var(--border)', borderRadius: 'var(--r-md)',
                  padding: 14
                }}>
                  <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 10 }}>
                    Tips
                  </div>
                  {[
                    'Describe 3+ symptoms for a prediction',
                    'Mention how long you\'ve had them',
                    'Include severity if relevant',
                    'Voice input works on most browsers'
                  ].map((tip, i) => (
                    <div key={i} style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 7, display: 'flex', gap: 8 }}>
                      <span style={{ color: 'var(--accent)', flexShrink: 0 }}>›</span>
                      {tip}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      <style>{`
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.3} }
      `}</style>
    </div>
  )
}
