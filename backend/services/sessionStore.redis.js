/**
 * CareWise Session Store — Redis Adapter
 * Drop-in replacement for services/sessionStore.js when Redis is available.
 *
 * Install: npm install ioredis
 * Set env: REDIS_URL=redis://localhost:6379
 *
 * Usage: replace require('./sessionStore') with require('./sessionStore.redis')
 */
const Redis = require('ioredis')
const { v4: uuidv4 } = require('uuid')

const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379')
const SESSION_TTL = 60 * 60 * 24  // 24 hours

function sessionKey(id)       { return `cw:session:${id}` }
function userSessionsKey(uid) { return `cw:user_sessions:${uid}` }

async function create(userId) {
  const session = {
    id: uuidv4(), userId,
    symptoms: [], negatedSymptoms: [],
    turnCount: 0, askedQuestions: [],
    history: [], prediction: null, explanation: null,
    status: 'active',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
  await redis.set(sessionKey(session.id), JSON.stringify(session), 'EX', SESSION_TTL)
  await redis.lpush(userSessionsKey(userId), session.id)
  await redis.expire(userSessionsKey(userId), SESSION_TTL)
  return session
}

async function get(sessionId) {
  const data = await redis.get(sessionKey(sessionId))
  return data ? JSON.parse(data) : null
}

async function getByUser(userId) {
  const ids = await redis.lrange(userSessionsKey(userId), 0, 49)
  const sessions = await Promise.all(ids.map(id => get(id)))
  return sessions
    .filter(Boolean)
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
}

async function update(sessionId, patch) {
  const session = await get(sessionId)
  if (!session) return null
  const updated = { ...session, ...patch, updatedAt: new Date().toISOString() }
  await redis.set(sessionKey(sessionId), JSON.stringify(updated), 'EX', SESSION_TTL)
  return updated
}

async function addTurn(sessionId, role, content, meta = {}) {
  const session = await get(sessionId)
  if (!session) return null
  session.history.push({ role, content, timestamp: new Date().toISOString(), ...meta })
  return update(sessionId, { history: session.history })
}

async function destroy(sessionId) {
  const session = await get(sessionId)
  if (session) {
    await redis.lrem(userSessionsKey(session.userId), 0, sessionId)
  }
  await redis.del(sessionKey(sessionId))
}

module.exports = { create, get, getByUser, update, addTurn, destroy }
