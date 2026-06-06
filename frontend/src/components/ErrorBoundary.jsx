import { Component } from 'react'

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null, info: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    this.setState({ info })
    console.error('[CareWise] Uncaught error:', error, info)
  }

  render() {
    if (this.state.error) {
      return (
        <div style={{
          minHeight: '100vh', display: 'flex', alignItems: 'center',
          justifyContent: 'center', padding: 32, position: 'relative', zIndex: 1
        }}>
          <div style={{
            maxWidth: 480, width: '100%',
            background: 'var(--bg-surface)', border: '1px solid var(--danger-dim)',
            borderRadius: 'var(--r-xl)', padding: 36
          }}>
            <div style={{
              width: 44, height: 44, borderRadius: 12,
              background: 'var(--danger-dim)', border: '1px solid rgba(255,95,109,0.25)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 20, marginBottom: 20
            }}>
              ⚠
            </div>
            <h2 style={{ fontSize: 18, fontWeight: 500, marginBottom: 10, color: 'var(--text-primary)' }}>
              Something went wrong
            </h2>
            <p style={{ fontSize: 14, color: 'var(--text-secondary)', marginBottom: 20, lineHeight: 1.6 }}>
              An unexpected error occurred. Your session data is preserved — refreshing the page should resolve this.
            </p>
            <div style={{
              background: 'var(--bg-elevated)', border: '1px solid var(--border)',
              borderRadius: 8, padding: '10px 14px', marginBottom: 24,
              fontFamily: 'var(--font-mono)', fontSize: 11,
              color: 'var(--text-muted)', wordBreak: 'break-word'
            }}>
              {this.state.error?.message || 'Unknown error'}
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button
                onClick={() => window.location.reload()}
                style={{
                  background: 'var(--accent)', color: '#0a0d0f',
                  border: 'none', borderRadius: 8, padding: '9px 20px',
                  fontSize: 13, fontWeight: 600, cursor: 'pointer',
                  fontFamily: 'var(--font-body)'
                }}
              >
                Reload page
              </button>
              <button
                onClick={() => this.setState({ error: null, info: null })}
                style={{
                  background: 'var(--bg-elevated)', color: 'var(--text-secondary)',
                  border: '1px solid var(--border)', borderRadius: 8, padding: '9px 20px',
                  fontSize: 13, cursor: 'pointer', fontFamily: 'var(--font-body)'
                }}
              >
                Try again
              </button>
            </div>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
