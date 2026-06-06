import { BarChart, Bar, XAxis, YAxis, Cell, Tooltip, ResponsiveContainer } from 'recharts'

const CustomTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div style={{
      background: 'var(--bg-overlay)', border: '1px solid var(--border)',
      borderRadius: 8, padding: '8px 12px', fontSize: 12,
      fontFamily: 'var(--font-mono)'
    }}>
      <div style={{ color: 'var(--text-primary)', marginBottom: 2 }}>{d.feature}</div>
      <div style={{ color: d.direction === 'positive' ? 'var(--accent)' : 'var(--danger)' }}>
        {d.direction === 'positive' ? '+' : '−'}{d.impact.toFixed(4)} impact
      </div>
    </div>
  )
}

export default function ShapChart({ explanation, prediction }) {
  if (!explanation?.top_features?.length) return null

  const data = explanation.top_features
    .slice(0, 8)
    .map(f => {
      const impact = f.importance ?? f.impact ?? 0
      return {
        feature: f.feature.length > 20 ? f.feature.slice(0, 18) + '…' : f.feature,
        fullFeature: f.feature,
        impact,
        direction: f.direction,
        value: f.direction === 'positive' ? impact : -impact
      }
    })
    .sort((a, b) => b.impact - a.impact)

  return (
    <div style={{
      background: 'var(--bg-elevated)', border: '1px solid var(--border)',
      borderRadius: 'var(--r-lg)', padding: 20, marginTop: 16
    }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
        <div>
          <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>
            SHAP Explanation
          </div>
          <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-primary)' }}>
            {prediction?.prediction}
          </div>
        </div>
        <div style={{
          background: 'var(--accent-subtle)', border: '1px solid var(--border-active)',
          borderRadius: 8, padding: '4px 10px', textAlign: 'right'
        }}>
          <div style={{ fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--accent)', textTransform: 'uppercase' }}>confidence</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--accent)', fontFamily: 'var(--font-mono)' }}>
            {Math.round((prediction?.confidence || 0) * 100)}%
          </div>
        </div>
      </div>

      {/* Chart */}
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data} layout="vertical" margin={{ left: 0, right: 16, top: 4, bottom: 4 }}>
          <XAxis type="number" domain={['auto', 'auto']} hide />
          <YAxis type="category" dataKey="feature" width={130}
            tick={{ fill: 'var(--text-secondary)', fontSize: 11, fontFamily: 'DM Mono' }} />
          <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
          <Bar dataKey="impact" radius={[0, 4, 4, 0]} maxBarSize={14}>
            {data.map((entry, i) => (
              <Cell key={i}
                fill={entry.direction === 'positive'
                  ? `rgba(0,229,160,${0.9 - i * 0.07})`
                  : `rgba(255,95,109,${0.9 - i * 0.07})`}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>

      {/* Legend */}
      <div style={{ display: 'flex', gap: 16, marginTop: 12, fontSize: 11, color: 'var(--text-secondary)' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 8, height: 8, borderRadius: 2, background: 'var(--accent)', display: 'inline-block' }} />
          Supports diagnosis
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 8, height: 8, borderRadius: 2, background: 'var(--danger)', display: 'inline-block' }} />
          Argues against
        </span>
        <span style={{ marginLeft: 'auto', fontFamily: 'var(--font-mono)' }}>
          base {explanation.base_value?.toFixed(3)}
        </span>
      </div>

      {/* Top conditions */}
      {prediction?.top_conditions?.length > 1 && (
        <div style={{ marginTop: 16, borderTop: '1px solid var(--border)', paddingTop: 14 }}>
          <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>
            Differential
          </div>
          {prediction.top_conditions.slice(0, 4).map((c, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 7 }}>
              <div style={{ flex: 1, fontSize: 12, color: i === 0 ? 'var(--text-primary)' : 'var(--text-secondary)' }}>
                {c.condition}
              </div>
              <div style={{ width: 120, height: 4, background: 'var(--bg-overlay)', borderRadius: 2 }}>
                <div style={{
                  width: `${Math.round(c.confidence * 100)}%`,
                  height: '100%', borderRadius: 2,
                  background: i === 0 ? 'var(--accent)' : 'var(--bg-hover)'
                }} />
              </div>
              <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', width: 32, textAlign: 'right' }}>
                {Math.round(c.confidence * 100)}%
              </div>
            </div>
          ))}
        </div>
      )}

      <p style={{ marginTop: 14, fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.5 }}>
        ⚠ This is an AI-assisted assessment, not a medical diagnosis. Please consult a healthcare professional.
      </p>
    </div>
  )
}
