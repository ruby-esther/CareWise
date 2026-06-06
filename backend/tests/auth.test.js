/**
 * CareWise Backend — Auth Route Tests
 * Run: npm test
 */
const request = require('supertest')
const app = require('../server')

describe('Auth Routes', () => {
  const testEmail = `test_${Date.now()}@carewise.test`
  const testPassword = 'TestPass1'
  let token

  test('POST /auth/register — creates account', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ email: testEmail, password: testPassword })
      .expect(201)
    expect(res.body.token).toBeDefined()
    expect(res.body.user.email).toBe(testEmail)
    token = res.body.token
  })

  test('POST /auth/register — rejects duplicate email', async () => {
    await request(app)
      .post('/auth/register')
      .send({ email: testEmail, password: testPassword })
      .expect(409)
  })

  test('POST /auth/register — rejects weak password', async () => {
    await request(app)
      .post('/auth/register')
      .send({ email: 'weak@test.com', password: 'weak' })
      .expect(400)
  })

  test('POST /auth/login — returns JWT', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({ email: testEmail, password: testPassword })
      .expect(200)
    expect(res.body.token).toBeDefined()
    token = res.body.token
  })

  test('POST /auth/login — rejects wrong password', async () => {
    await request(app)
      .post('/auth/login')
      .send({ email: testEmail, password: 'wrongPass99' })
      .expect(401)
  })

  test('GET /auth/me — returns user with valid token', async () => {
    const res = await request(app)
      .get('/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
    expect(res.body.email).toBe(testEmail)
  })

  test('GET /auth/me — rejects missing token', async () => {
    await request(app).get('/auth/me').expect(401)
  })

  test('GET /auth/me — rejects invalid token', async () => {
    await request(app)
      .get('/auth/me')
      .set('Authorization', 'Bearer invalid.token.here')
      .expect(401)
  })
})

describe('Health', () => {
  test('GET /health — returns ok', async () => {
    const res = await request(app).get('/health').expect(200)
    expect(res.body.status).toBe('ok')
  })
})
