/**
 * Store factory — selects the right adapter based on environment.
 *
 * Storage tiers:
 *   Development  : in-memory (zero config, data lost on restart)
 *   Staging/Prod : Redis (sessions) + PostgreSQL (users)
 *
 * To upgrade, just set DATABASE_URL and REDIS_URL in .env.
 * All adapters share the same interface — no other code changes needed.
 */

function getSessionStore() {
  if (process.env.REDIS_URL) {
    console.log('[store] Session store → Redis');
    return require('./sessionStore.redis');
  }
  console.log('[store] Session store → in-memory (set REDIS_URL for production)');
  return require('./sessionStore');
}

function getUserStore() {
  if (process.env.DATABASE_URL) {
    console.log('[store] User store → PostgreSQL');
    return require('./userStore.pg');
  }
  console.log('[store] User store → in-memory (set DATABASE_URL for production)');
  return require('./userStore');
}

module.exports = { getSessionStore, getUserStore };
