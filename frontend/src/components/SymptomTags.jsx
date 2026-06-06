export default function SymptomTags({ symptoms = [], negated = [] }) {
  if (!symptoms.length && !negated.length) return null
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: '10px 0 4px' }}>
      {symptoms.map(s => (
        <span key={s} style={{
          background: 'var(--accent-subtle)',
          border: '1px solid rgba(0,229,160,0.2)',
          color: 'var(--accent)',
          borderRadius: 20, padding: '2px 10px',
          fontSize: 11, fontFamily: 'var(--font-mono)'
        }}>
          {s}
        </span>
      ))}
      {negated.map(s => (
        <span key={s} style={{
          background: 'rgba(255,95,109,0.08)',
          border: '1px solid rgba(255,95,109,0.2)',
          color: 'var(--danger)',
          borderRadius: 20, padding: '2px 10px',
          fontSize: 11, fontFamily: 'var(--font-mono)',
          textDecoration: 'line-through'
        }}>
          {s}
        </span>
      ))}
    </div>
  )
}
