const { decide, mergeSymptoms, MIN_SYMPTOMS } = require('../services/dialogueManager')

describe('Dialogue Manager', () => {
  test('mergeSymptoms deduplicates', () => {
    const result = mergeSymptoms(['fever', 'cough'], ['cough', 'headache'])
    expect(result).toHaveLength(3)
    expect(result).toContain('fever')
    expect(result).toContain('headache')
  })

  test('decide returns ask_question when symptoms < MIN_SYMPTOMS', () => {
    const session = { symptoms: ['fever'], turnCount: 1, askedQuestions: [] }
    const nlp = { symptoms: ['fever'], intent: 'report_symptom', confidence: 0.9 }
    const result = decide(session, nlp)
    expect(result.action).toBe('ask_question')
  })

  test('decide returns predict when symptoms >= MIN_SYMPTOMS', () => {
    const session = {
      symptoms: ['fever', 'cough', 'fatigue'],
      turnCount: 2,
      askedQuestions: []
    }
    const nlp = { symptoms: ['fever', 'cough', 'fatigue'], intent: 'report_symptom', confidence: 0.95 }
    const result = decide(session, nlp)
    expect(result.action).toBe('predict')
  })

  test('decide returns end when turnCount >= MAX_TURNS', () => {
    const session = { symptoms: ['fever'], turnCount: 12, askedQuestions: [] }
    const nlp = { symptoms: [], intent: 'other', confidence: 0.5 }
    const result = decide(session, nlp)
    expect(result.action).toBe('end')
  })

  test('MIN_SYMPTOMS is 3', () => {
    expect(MIN_SYMPTOMS).toBe(3)
  })
})
