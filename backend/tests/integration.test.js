/**
 * CareWise Integration Tests — Full Pipeline
 */
const request = require('supertest')

jest.mock('../services/aiServiceClient', () => ({
  extractNLP: jest.fn().mockResolvedValue({
    symptoms: ['fever', 'cough', 'fatigue'],
    intent: 'report_symptom', confidence: 0.92,
    entities: [], negated_symptoms: []
  }),
  predict: jest.fn().mockResolvedValue({
    prediction: 'Influenza', confidence: 0.87,
    top_conditions: [
      { condition: 'Influenza', confidence: 0.87 },
      { condition: 'Common Cold', confidence: 0.08 }
    ],
    sufficient_symptoms: true
  }),
  explain: jest.fn().mockResolvedValue({
    top_features: [
      { feature: 'fever', impact: 0.42, direction: 'positive' },
      { feature: 'fatigue', impact: 0.28, direction: 'positive' }
    ],
    base_value: 0.04, predicted_value: 0.87, summary: 'Key factors.'
  }),
  healthCheck: jest.fn().mockResolvedValue({ status: 'ok' })
}))

jest.mock('../services/llmService', () => ({
  generateResponse: jest.fn().mockResolvedValue({
    text: 'Assessment: Influenza 87% confidence.',
    source: 'llm'
  }),
  buildFallback: jest.requireActual('../services/llmService').buildFallback
}))

const app = require('../server')

let _n = 0
const ue = () => `i${Date.now()}${++_n}@t.com`

async function reg() {
  const r = await request(app).post('/auth/register').send({ email: ue(), password: 'IntPass1' })
  if (!r.body.token) throw new Error(`reg failed: ${JSON.stringify(r.body)}`)
  return r.body.token
}

async function newSess(tok) {
  const r = await request(app).post('/chat/start').set('Authorization', `Bearer ${tok}`)
  if (!r.body.sessionId) throw new Error(`sess failed: ${JSON.stringify(r.body)}`)
  return r.body.sessionId
}

const chat = (tok, sid, text) =>
  request(app).post('/chat/message')
    .set('Authorization', `Bearer ${tok}`)
    .send({ sessionId: sid, text })

// ── Auth ──────────────────────────────────────────────────────────────────
describe('Auth', () => {
  test('register → 3-part JWT', async () => {
    const r = await request(app).post('/auth/register')
      .send({ email: ue(), password: 'IntPass1' }).expect(201)
    expect(r.body.token.split('.').length).toBe(3)
  })

  test('login → JWT for existing user', async () => {
    const e = ue()
    await request(app).post('/auth/register').send({ email: e, password: 'IntPass1' })
    const r = await request(app).post('/auth/login')
      .send({ email: e, password: 'IntPass1' }).expect(200)
    expect(r.body.token).toBeDefined()
  })

  test('wrong password → 401', async () => {
    const e = ue()
    await request(app).post('/auth/register').send({ email: e, password: 'IntPass1' })
    await request(app).post('/auth/login').send({ email: e, password: 'Bad1' }).expect(401)
  })

  test('duplicate email → 409', async () => {
    const e = ue()
    await request(app).post('/auth/register').send({ email: e, password: 'IntPass1' })
    await request(app).post('/auth/register').send({ email: e, password: 'IntPass1' }).expect(409)
  })

  test('unauthenticated request → 401', () =>
    request(app).post('/chat/start').expect(401))

  test('bad token → 401', () =>
    request(app).get('/auth/me').set('Authorization', 'Bearer bad.tok.en').expect(401))
})

// ── Session ───────────────────────────────────────────────────────────────
describe('Session lifecycle', () => {
  test('new session is active with no symptoms', async () => {
    const tok = await reg()
    const sid = await newSess(tok)
    const r = await request(app).get(`/chat/session/${sid}`)
      .set('Authorization', `Bearer ${tok}`).expect(200)
    expect(r.body.status).toBe('active')
    expect(r.body.symptoms).toHaveLength(0)
  })

  test('other user cannot access session → 403', async () => {
    const tok = await reg()
    const tok2 = await reg()
    const sid = await newSess(tok)
    await request(app).get(`/chat/session/${sid}`)
      .set('Authorization', `Bearer ${tok2}`).expect(403)
  })

  test('delete session → 200; subsequent get → 404', async () => {
    const tok = await reg()
    const sid = await newSess(tok)
    await request(app).delete(`/session/${sid}`)
      .set('Authorization', `Bearer ${tok}`).expect(200)
    await request(app).get(`/chat/session/${sid}`)
      .set('Authorization', `Bearer ${tok}`).expect(404)
  })
})

// ── ask_question path ─────────────────────────────────────────────────────
describe('Dialogue — ask_question', () => {
  test('1 symptom → ask_question action', async () => {
    const tok = await reg()
    const sid = await newSess(tok)
    require('../services/aiServiceClient').extractNLP.mockResolvedValueOnce({
      symptoms: ['fever'], intent: 'report_symptom', confidence: 0.85,
      entities: [], negated_symptoms: []
    })
    const r = await chat(tok, sid, 'I have a fever').expect(200)
    expect(r.body.action).toBe('ask_question')
    expect(r.body.structured.symptoms).toContain('fever')
    expect(r.body.message.length).toBeGreaterThan(0)
  })
})

// ── predict path ──────────────────────────────────────────────────────────
describe('Dialogue — predict', () => {
  test('3+ symptoms → predict with XGBoost + SHAP result', async () => {
    const tok = await reg()
    const sid = await newSess(tok)
    const r = await chat(tok, sid, 'fever cough fatigue').expect(200)
    expect(r.body.action).toBe('predict')
    expect(r.body.structured.prediction.prediction).toBe('Influenza')
    expect(r.body.structured.prediction.confidence).toBe(0.87)
    expect(r.body.structured.explanation.top_features.length).toBeGreaterThan(0)
    expect(r.body.llmSource).toBe('llm')
  })

  test('session completed after predict', async () => {
    const tok = await reg()
    const sid = await newSess(tok)
    await chat(tok, sid, 'fever cough fatigue').expect(200)
    const r = await request(app).get(`/chat/session/${sid}`)
      .set('Authorization', `Bearer ${tok}`).expect(200)
    expect(r.body.status).toBe('completed')
    expect(r.body.prediction).toBeDefined()
  })

  test('completed session rejects new messages → 400', async () => {
    const tok = await reg()
    const sid = await newSess(tok)
    await chat(tok, sid, 'fever cough fatigue').expect(200)
    const r = await chat(tok, sid, 'one more').expect(400)
    expect(r.body.error).toContain('completed')
  })
})

// ── LLM fallback ──────────────────────────────────────────────────────────
describe('LLM fallback', () => {
  test('fallback source preserved in response body', async () => {
    const tok = await reg()
    const sid = await newSess(tok)
    require('../services/llmService').generateResponse.mockResolvedValueOnce({
      text: "I'm having trouble generating a response, but here's your result:\n\n**Assessment:** Influenza (87%)",
      source: 'fallback'
    })
    const r = await chat(tok, sid, 'fever cough fatigue').expect(200)
    expect(r.body.llmSource).toBe('fallback')
    expect(r.body.message).toContain("I'm having trouble")
    expect(r.body.structured.prediction).toBeDefined()
  })

  test('message is always non-empty regardless of LLM status', async () => {
    const tok = await reg()
    const sid = await newSess(tok)
    require('../services/llmService').generateResponse.mockResolvedValueOnce({
      text: 'Fallback response text.',
      source: 'fallback'
    })
    const r = await chat(tok, sid, 'fever cough fatigue').expect(200)
    expect(r.body.message.length).toBeGreaterThan(5)
  })
})

// ── Negation ──────────────────────────────────────────────────────────────
describe('Negation handling', () => {
  test('negated symptoms excluded from positive list', async () => {
    const tok = await reg()
    const sid = await newSess(tok)
    require('../services/aiServiceClient').extractNLP.mockResolvedValueOnce({
      symptoms: ['cough'], intent: 'report_symptom', confidence: 0.9,
      entities: [], negated_symptoms: ['fever']
    })
    const r = await chat(tok, sid, 'cough but no fever').expect(200)
    expect(r.body.structured.symptoms).toContain('cough')
    expect(r.body.structured.symptoms).not.toContain('fever')
  })
})

// ── End phrase ────────────────────────────────────────────────────────────
describe('Graceful session end', () => {
  test('goodbye phrase → end action + disclaimer', async () => {
    const tok = await reg()
    const sid = await newSess(tok)
    const r = await chat(tok, sid, 'goodbye that is all').expect(200)
    expect(r.body.action).toBe('end')
    expect(r.body.message).toContain('healthcare professional')
  })
})

// ── Input validation ──────────────────────────────────────────────────────
describe('Input validation', () => {
  test('empty text → 400', async () => {
    const tok = await reg()
    const sid = await newSess(tok)
    await chat(tok, sid, '').expect(400)
  })

  test('missing sessionId → 400', async () => {
    const tok = await reg()
    await request(app).post('/chat/message')
      .set('Authorization', `Bearer ${tok}`)
      .send({ text: 'hello' }).expect(400)
  })

  test('invalid UUID sessionId → 400', async () => {
    const tok = await reg()
    await request(app).post('/chat/message')
      .set('Authorization', `Bearer ${tok}`)
      .send({ sessionId: 'not-a-uuid', text: 'hello' }).expect(400)
  })
})

// ── Health ────────────────────────────────────────────────────────────────
describe('Health', () => {
  test('GET /health → ok with store types', async () => {
    const r = await request(app).get('/health').expect(200)
    expect(r.body.status).toBe('ok')
    expect(r.body.stores).toBeDefined()
    expect(typeof r.body.stores.sessions).toBe('string')
    expect(typeof r.body.stores.users).toBe('string')
  })
})

// ── Session listing ───────────────────────────────────────────────────────
describe('Session history', () => {
  test('/session/list returns array', async () => {
    const tok = await reg()
    const r = await request(app).get('/session/list')
      .set('Authorization', `Bearer ${tok}`).expect(200)
    expect(Array.isArray(r.body.sessions)).toBe(true)
  })

  test('/chat/sessions returns array', async () => {
    const tok = await reg()
    const r = await request(app).get('/chat/sessions')
      .set('Authorization', `Bearer ${tok}`).expect(200)
    expect(Array.isArray(r.body)).toBe(true)
  })
})
