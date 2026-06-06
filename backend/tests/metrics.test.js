/**
 * CareWise Metrics Tests
 */
const { recordLLMSource, recordDialogueAction, getMetrics } = require('../middleware/metrics')

describe('Metrics middleware', () => {
  beforeEach(() => {
    // Reset by requiring a fresh instance via jest module isolation
    jest.resetModules()
  })

  test('getMetrics returns expected shape', () => {
    const { getMetrics } = require('../middleware/metrics')
    const m = getMetrics()
    expect(m).toHaveProperty('uptime_seconds')
    expect(m).toHaveProperty('total_requests')
    expect(m).toHaveProperty('status_codes')
    expect(m).toHaveProperty('response_time_ms')
    expect(m).toHaveProperty('llm')
    expect(m).toHaveProperty('dialogue_actions')
    expect(m).toHaveProperty('timestamp')
  })

  test('recordLLMSource increments correctly', () => {
    const { recordLLMSource, getMetrics } = require('../middleware/metrics')
    recordLLMSource('llm')
    recordLLMSource('llm')
    recordLLMSource('fallback')
    const m = getMetrics()
    expect(m.llm.llm).toBeGreaterThanOrEqual(2)
    expect(m.llm.fallback).toBeGreaterThanOrEqual(1)
  })

  test('success_rate_pct is calculated correctly', () => {
    const { recordLLMSource, getMetrics } = require('../middleware/metrics')
    // Use fresh import via jest isolation would reset, but counters persist
    // Just verify the math with current state
    const before = getMetrics().llm
    recordLLMSource('llm')
    recordLLMSource('llm')
    recordLLMSource('llm')
    recordLLMSource('fallback')
    const after = getMetrics().llm
    const total = after.llm + after.fallback
    const expected = Math.round((after.llm / total) * 100)
    expect(after.success_rate_pct).toBe(expected)
  })

  test('recordDialogueAction tracks all action types', () => {
    const { recordDialogueAction, getMetrics } = require('../middleware/metrics')
    recordDialogueAction('ask_question')
    recordDialogueAction('predict')
    recordDialogueAction('end')
    recordDialogueAction('invalid_action') // should be silently ignored
    const m = getMetrics()
    expect(m.dialogue_actions.ask_question).toBeGreaterThanOrEqual(1)
    expect(m.dialogue_actions.predict).toBeGreaterThanOrEqual(1)
    expect(m.dialogue_actions.end).toBeGreaterThanOrEqual(1)
  })

  test('response times are tracked (via mock)', () => {
    const { getMetrics } = require('../middleware/metrics')
    const m = getMetrics()
    expect(m.response_time_ms).toHaveProperty('p50')
    expect(m.response_time_ms).toHaveProperty('p95')
    expect(m.response_time_ms).toHaveProperty('p99')
    expect(m.response_time_ms).toHaveProperty('mean')
  })

  test('ignores unknown llm source values', () => {
    const { recordLLMSource, getMetrics } = require('../middleware/metrics')
    const before = getMetrics().llm
    recordLLMSource('unknown_source')
    const after = getMetrics().llm
    expect(after.llm).toBe(before.llm)
    expect(after.fallback).toBe(before.fallback)
  })
})
