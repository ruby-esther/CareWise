import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useNavigate } from 'react-router-dom'

const styles = {
  root: {
    minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
    padding: 24, position: 'relative', zIndex: 1
  },
  card: {
    width: '100%', maxWidth: 420,
    background: 'var(--bg-surface)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--r-xl)',
    padding: '40px 36px',
    position: 'relative',
    overflow: 'hidden'
  },
  glow: {
    position: 'absolute', top: -60, right: -60,
    width: 200, height: 200,
    background: 'radial-gradient(circle, rgba(0,229,160,0.12) 0%, transparent 70%)',
    pointerEvents: 'none'
  },
  logo: {
    display: 'flex', alignItems: 'center', gap: 10, marginBottom: 32
  },
  logoMark: {
    width: 32, height: 32, borderRadius: 8,
    background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 16, fontWeight: 700, color: '#0a0d0f'
  },
  logoText: {
    fontSize: 18, fontWeight: 600, letterSpacing: '-0.02em'
  },
  logoSub: {
    fontSize: 11, color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)',
    textTransform: 'uppercase', letterSpacing: '0.1em'
  },
  tabs: {
    display: 'flex', gap: 4, marginBottom: 28,
    background: 'var(--bg-base)', borderRadius: 'var(--r-md)',
    padding: 4
  },
  tab: {
    flex: 1, padding: '8px 0', border: 'none', cursor: 'pointer',
    borderRadius: 8, fontSize: 13, fontWeight: 500, transition: 'all var(--t-fast)',
    fontFamily: 'var(--font-body)'
  },
  field: { marginBottom: 16 },
  label: {
    display: 'block', fontSize: 11, fontFamily: 'var(--font-mono)',
    color: 'var(--text-secondary)', textTransform: 'uppercase',
    letterSpacing: '0.08em', marginBottom: 6
  },
  input: {
    width: '100%', padding: '10px 14px',
    background: 'var(--bg-elevated)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--r-md)',
    color: 'var(--text-primary)',
    fontSize: 14, fontFamily: 'var(--font-body)',
    outline: 'none', transition: 'border var(--t-fast)'
  },
  row: { display: 'flex', gap: 12 },
  select: {
    width: '100%', padding: '10px 14px',
    background: 'var(--bg-elevated)',
    border: '1px solid var(--border)',
    borderRadius: 'var(--r-md)',
    color: 'var(--text-primary)',
    fontSize: 14, fontFamily: 'var(--font-body)',
    outline: 'none'
  },
  btn: {
    width: '100%', padding: '12px', marginTop: 8,
    background: 'var(--accent)', border: 'none',
    borderRadius: 'var(--r-md)', color: '#0a0d0f',
    fontSize: 14, fontWeight: 600, cursor: 'pointer',
    fontFamily: 'var(--font-body)',
    transition: 'opacity var(--t-fast)'
  },
  err: {
    marginTop: 12, padding: '10px 14px',
    background: 'var(--danger-dim)',
    border: '1px solid rgba(255,95,109,0.25)',
    borderRadius: 'var(--r-md)',
    fontSize: 13, color: 'var(--danger)'
  },
  disclaimer: {
    marginTop: 20, fontSize: 11, color: 'var(--text-muted)',
    textAlign: 'center', lineHeight: 1.5
  }
}

export default function LoginPage() {
  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [age, setAge] = useState('')
  const [sex, setSex] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const { login, register } = useAuth()
  const navigate = useNavigate()

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      if (mode === 'login') {
        await login(email, password)
      } else {
        await register(email, password, age ? parseInt(age) : undefined, sex || undefined)
      }
      navigate('/chat')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const activeTab = { background: 'var(--bg-overlay)', color: 'var(--text-primary)' }
  const inactiveTab = { background: 'transparent', color: 'var(--text-secondary)' }

  return (
    <div style={styles.root}>
      <div style={styles.card}>
        <div style={styles.glow} />
        <div style={styles.logo}>
          <div style={styles.logoMark}>C</div>
          <div>
            <div style={styles.logoText}>CareWise</div>
            <div style={styles.logoSub}>AI Health Assistant</div>
          </div>
        </div>

        <div style={styles.tabs}>
          <button style={{ ...styles.tab, ...(mode === 'login' ? activeTab : inactiveTab) }}
            onClick={() => { setMode('login'); setError('') }}>
            Sign in
          </button>
          <button style={{ ...styles.tab, ...(mode === 'register' ? activeTab : inactiveTab) }}
            onClick={() => { setMode('register'); setError('') }}>
            Create account
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div style={styles.field}>
            <label style={styles.label}>Email address</label>
            <input style={styles.input} type="email" value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="you@example.com" required
              onFocus={e => e.target.style.borderColor = 'var(--border-active)'}
              onBlur={e => e.target.style.borderColor = 'var(--border)'}
            />
          </div>
          <div style={styles.field}>
            <label style={styles.label}>Password</label>
            <input style={styles.input} type="password" value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'Min 8 chars, 1 uppercase, 1 number' : '••••••••'}
              required
              onFocus={e => e.target.style.borderColor = 'var(--border-active)'}
              onBlur={e => e.target.style.borderColor = 'var(--border)'}
            />
          </div>

          {mode === 'register' && (
            <div style={styles.row}>
              <div style={{ ...styles.field, flex: 1 }}>
                <label style={styles.label}>Age (optional)</label>
                <input style={styles.input} type="number" value={age}
                  onChange={e => setAge(e.target.value)} placeholder="—" min={0} max={120}
                  onFocus={e => e.target.style.borderColor = 'var(--border-active)'}
                  onBlur={e => e.target.style.borderColor = 'var(--border)'}
                />
              </div>
              <div style={{ ...styles.field, flex: 1 }}>
                <label style={styles.label}>Sex (optional)</label>
                <select style={styles.select} value={sex} onChange={e => setSex(e.target.value)}>
                  <option value="">—</option>
                  <option value="M">Male</option>
                  <option value="F">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>
          )}

          {error && <div style={styles.err}>{error}</div>}

          <button style={{ ...styles.btn, opacity: loading ? 0.6 : 1 }}
            type="submit" disabled={loading}>
            {loading ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <p style={styles.disclaimer}>
          CareWise provides AI-assisted symptom assessment only.<br />
          Always consult a qualified healthcare professional.
        </p>
      </div>
    </div>
  )
}
