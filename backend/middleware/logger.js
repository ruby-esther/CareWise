/**
 * Structured request/response logger for CareWise.
 * Logs JSON lines in production, readable lines in development.
 * Redacts sensitive fields (password, token) from request bodies.
 */
const REDACT = new Set(['password', 'token', 'passwordHash', 'authorization']);

function redact(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  return Object.fromEntries(
    Object.entries(obj).map(([k, v]) =>
      REDACT.has(k.toLowerCase()) ? [k, '[redacted]'] : [k, v]
    )
  );
}

function logger(req, res, next) {
  const start = Date.now();
  const { method, originalUrl, ip } = req;

  res.on('finish', () => {
    const ms = Date.now() - start;
    const log = {
      ts: new Date().toISOString(),
      method,
      path: originalUrl,
      status: res.statusCode,
      ms,
      ip: req.headers['x-forwarded-for'] || ip,
      userId: req.userId || null,
    };

    if (process.env.NODE_ENV === 'production') {
      process.stdout.write(JSON.stringify(log) + '\n');
    } else {
      const color = res.statusCode >= 500 ? '\x1b[31m'
                  : res.statusCode >= 400 ? '\x1b[33m'
                  : res.statusCode >= 200 ? '\x1b[32m' : '\x1b[0m';
      console.log(`${color}${method} ${originalUrl} ${res.statusCode}\x1b[0m ${ms}ms`);
    }
  });

  next();
}

module.exports = { logger };
