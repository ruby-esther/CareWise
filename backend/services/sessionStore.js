/**
 * Session Store — in-memory per-user conversation state.
 * Replace with Redis in production.
 *
 * Session shape:
 * {
 *   id: string,
 *   userId: string,
 *   symptoms: string[],
 *   negatedSymptoms: string[],
 *   turnCount: number,
 *   askedQuestions: string[],
 *   history: Array<{ role, content, timestamp }>,
 *   prediction: object | null,
 *   explanation: object | null,
 *   status: 'active' | 'completed',
 *   createdAt: string,
 *   updatedAt: string
 * }
 */
const { v4: uuidv4 } = require('uuid');

const sessions = new Map();

function create(userId) {
  const session = {
    id: uuidv4(),
    userId,
    symptoms: [],
    negatedSymptoms: [],
    turnCount: 0,
    askedQuestions: [],
    history: [],
    prediction: null,
    explanation: null,
    status: 'active',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  sessions.set(session.id, session);
  return session;
}

function get(sessionId) {
  return sessions.get(sessionId) || null;
}

function getByUser(userId) {
  return Array.from(sessions.values())
    .filter(s => s.userId === userId)
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
}

function update(sessionId, patch) {
  const session = sessions.get(sessionId);
  if (!session) return null;
  Object.assign(session, patch, { updatedAt: new Date().toISOString() });
  return session;
}

function addTurn(sessionId, role, content, meta = {}) {
  const session = sessions.get(sessionId);
  if (!session) return null;
  session.history.push({
    role,
    content,
    timestamp: new Date().toISOString(),
    ...meta
  });
  session.updatedAt = new Date().toISOString();
  return session;
}

function destroy(sessionId) {
  sessions.delete(sessionId);
}

module.exports = { create, get, getByUser, update, addTurn, destroy };
