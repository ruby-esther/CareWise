/**
 * Session management routes
 * GET  /session/list   — all sessions for current user
 * DELETE /session/:id  — delete a session
 */
const express = require('express');
const { param } = require('express-validator');
const { verifyJWT } = require('../middleware/auth');
const sessionStore = require('../services/sessionStore');

const router = express.Router();
router.use(verifyJWT);

router.get('/list', (req, res) => {
  const sessions = sessionStore.getByUser(req.userId).map(s => ({
    id: s.id,
    status: s.status,
    symptoms: s.symptoms,
    prediction: s.prediction ? {
      condition: s.prediction.prediction,
      confidence: s.prediction.confidence
    } : null,
    turnCount: s.turnCount,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt
  }));
  return res.json({ sessions });
});

router.delete('/:id', [param('id').isUUID()], (req, res) => {
  const session = sessionStore.get(req.params.id);
  if (!session) return res.status(404).json({ error: 'Not found' });
  if (session.userId !== req.userId) return res.status(403).json({ error: 'Forbidden' });
  sessionStore.destroy(req.params.id);
  return res.json({ deleted: true });
});

module.exports = router;
