const { buildFallback } = require('../services/llmService')

describe('LLM Service — fallback', () => {
  const structured = {
    symptoms: ['fever', 'cough', 'fatigue'],
    intent: 'report_symptom',
    prediction: 'Influenza',
    confidence: 0.87,
    explanation: {
      top_features: [
        { feature: 'fever', impact: 0.42, direction: 'positive' },
        { feature: 'muscle pain', impact: 0.31, direction: 'positive' }
      ]
    },
    nextAction: 'predict'
  }

  test('buildFallback includes prediction name', () => {
    const msg = buildFallback(structured)
    expect(msg).toContain('Influenza')
  })

  test('buildFallback includes confidence percentage', () => {
    const msg = buildFallback(structured)
    expect(msg).toContain('87%')
  })

  test('buildFallback includes symptoms', () => {
    const msg = buildFallback(structured)
    expect(msg).toContain('fever')
  })

  test('buildFallback includes fallback header message', () => {
    const msg = buildFallback(structured)
    expect(msg).toContain("I'm having trouble generating a detailed response")
  })

  test('buildFallback handles missing prediction', () => {
    const msg = buildFallback({ ...structured, prediction: null, confidence: 0 })
    expect(msg).toBeDefined()
    expect(typeof msg).toBe('string')
  })
})
