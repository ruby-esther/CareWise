/**
 * CareWise Metrics Middleware
 * Lightweight in-process analytics — no external service needed.
 *
 * Tracks:
 *  - Request counts per route and status
 *  - Response time histograms
 *  - Active sessions count
 *  - LLM success vs fallback ratio
 *  - Dialogue action distribution
 *
 * Exposed at GET /metrics (JSON, protected by METRICS_TOKEN env var)
 */

const counters = {
  requests:      {},   // "METHOD /path" → count
  statusCodes:   {},   // "2xx" | "4xx" | "5xx" → count
  responseTimes: [],   // last 1000 response times (ms)
  llmSource:     { llm: 0, fallback: 0 },
  dialogueActions: { ask_question: 0, predict: 0, end: 0 },
  errors:        0,
  startTime:     Date.now()
};

function inc(obj, key) {
  obj[key] = (obj[key] || 0) + 1;
}

function metricsMiddleware(req, res, next) {
  const start = Date.now();

  res.on('finish', () => {
    const ms = Date.now() - start;
    const route = `${req.method} ${req.route?.path || req.path}`;

    inc(counters.requests, route);

    const bucket = res.statusCode >= 500 ? '5xx'
                 : res.statusCode >= 400 ? '4xx' : '2xx';
    inc(counters.statusCodes, bucket);

    if (res.statusCode >= 500) counters.errors++;

    counters.responseTimes.push(ms);
    if (counters.responseTimes.length > 1000) {
      counters.responseTimes.shift();
    }
  });

  next();
}

function recordLLMSource(source) {
  if (source === 'llm' || source === 'fallback') {
    counters.llmSource[source]++;
  }
}

function recordDialogueAction(action) {
  if (action in counters.dialogueActions) {
    counters.dialogueActions[action]++;
  }
}

function getMetrics() {
  const times = counters.responseTimes;
  const sorted = [...times].sort((a, b) => a - b);

  const p50  = sorted[Math.floor(sorted.length * 0.50)] || 0;
  const p95  = sorted[Math.floor(sorted.length * 0.95)] || 0;
  const p99  = sorted[Math.floor(sorted.length * 0.99)] || 0;
  const mean = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : 0;

  const totalReqs = Object.values(counters.requests).reduce((a, b) => a + b, 0);
  const uptimeS   = Math.round((Date.now() - counters.startTime) / 1000);

  const llmTotal   = counters.llmSource.llm + counters.llmSource.fallback;
  const llmSuccPct = llmTotal > 0 ? Math.round((counters.llmSource.llm / llmTotal) * 100) : 0;

  return {
    uptime_seconds:    uptimeS,
    total_requests:    totalReqs,
    requests_per_route: counters.requests,
    status_codes:      counters.statusCodes,
    errors:            counters.errors,
    response_time_ms:  { p50, p95, p99, mean },
    llm: {
      ...counters.llmSource,
      success_rate_pct: llmSuccPct
    },
    dialogue_actions:  counters.dialogueActions,
    timestamp:         new Date().toISOString()
  };
}

module.exports = { metricsMiddleware, recordLLMSource, recordDialogueAction, getMetrics };
