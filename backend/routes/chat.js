/**
 * CareWise Chat Route
 * POST /chat/message  — main pipeline endpoint
 * POST /chat/start    — begin a new session
 * GET  /chat/session/:id — get session state
 *
 * Pipeline:
 * 1. Verify JWT
 * 2. Get/create session
 * 3. NLP extraction (FastAPI)
 * 4. Dialogue Manager decision
 * 5. If predict → ML prediction + SHAP (FastAPI)
 * 6. LLM formatting (HF API, async, non-blocking)
 * 7. Return structured response + LLM text
 */
const express = require('express');
const { body, param, validationResult } = require('express-validator');
const { verifyJWT } = require('../middleware/auth');
const aiClient = require('../services/aiServiceClient');
const dialogueManager = require('../services/dialogueManager');
const llmService = require('../services/llmService');
const sessionStore = require('../services/sessionStore');
const userStore = require('../services/userStore');

const router = express.Router();

// All chat routes require JWT
router.use(verifyJWT);

// ─── Start session ─────────────────────────────────────────────────────────
router.post('/start', (req, res) => {
  const session = sessionStore.create(req.userId);
  sessionStore.addTurn(session.id, 'assistant',
    "Hello! I'm CareWise, your healthcare assistant. Please describe your symptoms and I'll help assess them. What brings you in today?",
    { action: 'greeting' }
  );
  return res.json({
    sessionId: session.id,
    message: "Hello! I'm CareWise, your healthcare assistant. Please describe your symptoms and I'll help assess them. What brings you in today?"
  });
});

// ─── Main message endpoint ─────────────────────────────────────────────────
router.post('/message', [
  body('sessionId').isUUID().withMessage('Valid sessionId required'),
  body('text').isString().trim().isLength({ min: 1, max: 2000 }).withMessage('Message text required')
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  const { sessionId, text } = req.body;

  // Validate session ownership
  const session = sessionStore.get(sessionId);
  if (!session) return res.status(404).json({ error: 'Session not found' });
  if (session.userId !== req.userId) return res.status(403).json({ error: 'Forbidden' });
  if (session.status === 'completed') {
    return res.status(400).json({ error: 'Session already completed. Start a new session.' });
  }

  // Check for explicit end phrases
  const endPhrases = ['goodbye', 'bye', 'exit', 'quit', "that's all", 'no more symptoms'];
  if (endPhrases.some(p => text.toLowerCase().includes(p))) {
    sessionStore.update(sessionId, { status: 'completed' });
    sessionStore.addTurn(sessionId, 'user', text);
    const endMsg = "Thank you for using CareWise. Please remember that this is an AI-assisted assessment — always consult a qualified healthcare professional for a proper diagnosis. Take care!";
    sessionStore.addTurn(sessionId, 'assistant', endMsg, { action: 'end' });
    return res.json({
      action: 'end',
      message: endMsg,
      session: sanitizeSession(session)
    });
  }

  // Record user turn
  sessionStore.addTurn(sessionId, 'user', text);
  sessionStore.update(sessionId, { turnCount: session.turnCount + 1 });

  // Get patient profile for ML context
  const user = userStore.findById(req.userId);
  const patientAge = user?.profile?.age || null;
  const patientSex = user?.profile?.sex || null;

  let nlpResult, prediction, explanation, action, followUpQuestion;

  // ── Step 1: NLP ────────────────────────────────────────────────────────
  try {
    nlpResult = await aiClient.extractNLP({
      text,
      conversationHistory: session.history,
      patientAge,
      patientSex
    });
  } catch (err) {
    console.error('[Chat] NLP service error:', err.message);
    return res.status(503).json({ error: 'AI service unavailable. Please try again.' });
  }

  // Merge symptoms into session
  const mergedSymptoms = dialogueManager.mergeSymptoms(
    session.symptoms,
    nlpResult.symptoms
  );
  const mergedNegated = dialogueManager.mergeSymptoms(
    session.negatedSymptoms || [],
    nlpResult.negated_symptoms || []
  );

  // Remove negated symptoms from positives
  const cleanedSymptoms = mergedSymptoms.filter(s => !mergedNegated.includes(s));

  sessionStore.update(sessionId, {
    symptoms: cleanedSymptoms,
    negatedSymptoms: mergedNegated
  });

  // ── Step 2: Dialogue Decision ─────────────────────────────────────────
  const updatedSession = sessionStore.get(sessionId);
  const dmResult = dialogueManager.decide(updatedSession, nlpResult, cleanedSymptoms);
  action = dmResult.action;
  followUpQuestion = dmResult.question;

  if (action === 'ask_question' && followUpQuestion) {
    sessionStore.update(sessionId, {
      askedQuestions: [...(session.askedQuestions || []), followUpQuestion]
    });
  }

  // ── Step 3: ML Prediction + SHAP (only if action is 'predict') ────────
  if (action === 'predict') {
    try {
      [prediction, explanation] = await Promise.all([
        aiClient.predict({ symptoms: cleanedSymptoms, patientAge, patientSex }),
        aiClient.explain({ symptoms: cleanedSymptoms, patientAge, patientSex })
      ]);
      sessionStore.update(sessionId, { prediction, explanation, status: 'completed' });
    } catch (err) {
      console.error('[Chat] ML service error:', err.message);
      // Degrade gracefully — ask for more symptoms instead of crashing
      action = 'ask_question';
      followUpQuestion = "Could you describe your main symptoms in more detail?";
    }
  }

  // ── Step 4: LLM Formatting (async, non-blocking) ──────────────────────
  const structured = {
    symptoms: cleanedSymptoms,
    intent: nlpResult.intent,
    prediction: prediction?.prediction || null,
    confidence: prediction?.confidence || 0,
    explanation: explanation || null,
    nextAction: action,
    followUpQuestion
  };

  const llmResult = await llmService.generateResponse(structured);

  // Build final assistant message
  let assistantMessage = llmResult.text;

  // Append follow-up question if asking
  if (action === 'ask_question' && followUpQuestion && llmResult.source === 'llm') {
    // LLM should have included the question; if not, append
    if (!assistantMessage.toLowerCase().includes('?')) {
      assistantMessage += `\n\n${followUpQuestion}`;
    }
  } else if (action === 'ask_question' && followUpQuestion && llmResult.source === 'fallback') {
    assistantMessage += `\n\n${followUpQuestion}`;
  }

  sessionStore.addTurn(sessionId, 'assistant', assistantMessage, {
    action,
    prediction: prediction || null,
    explanation: explanation || null,
    llmSource: llmResult.source
  });

  const finalSession = sessionStore.get(sessionId);

  return res.json({
    action,
    message: assistantMessage,
    llmSource: llmResult.source,
    structured: {
      symptoms: cleanedSymptoms,
      nlp: nlpResult,
      prediction: prediction || null,
      explanation: explanation || null
    },
    session: sanitizeSession(finalSession)
  });
});

// ─── Get session ────────────────────────────────────────────────────────────
router.get('/session/:id', [
  param('id').isUUID()
], (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

  const session = sessionStore.get(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found' });
  if (session.userId !== req.userId) return res.status(403).json({ error: 'Forbidden' });

  return res.json(sanitizeSession(session));
});

// ─── List user sessions ─────────────────────────────────────────────────────
router.get('/sessions', (req, res) => {
  const sessions = sessionStore.getByUser(req.userId);
  return res.json(sessions.map(sanitizeSession));
});

// Strip internal fields before sending to client
function sanitizeSession(session) {
  return {
    id: session.id,
    status: session.status,
    symptoms: session.symptoms,
    prediction: session.prediction,
    explanation: session.explanation,
    turnCount: session.turnCount,
    history: session.history,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt
  };
}

module.exports = router;
