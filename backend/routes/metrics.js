/**
 * GET /metrics — operational analytics endpoint.
 * Protected by METRICS_TOKEN env var (Bearer token).
 * Returns JSON metrics snapshot.
 */
const express = require('express');
const { getMetrics } = require('../middleware/metrics');

const router = express.Router();

router.get('/', (req, res) => {
  const token = process.env.METRICS_TOKEN;

  if (token) {
    const auth = req.headers.authorization;
    if (!auth || auth !== `Bearer ${token}`) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
  }

  return res.json(getMetrics());
});

module.exports = router;
