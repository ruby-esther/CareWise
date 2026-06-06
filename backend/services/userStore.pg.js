/**
 * CareWise User Store — PostgreSQL Adapter
 * Drop-in replacement for services/userStore.js
 *
 * Install: npm install pg
 * Set env: DATABASE_URL=postgresql://user:pass@localhost:5432/carewise
 *
 * Run schema migration first:
 *   node services/userStore.pg.js --migrate
 */
const { Pool } = require('pg')

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS users (
    id          UUID PRIMARY KEY,
    email       TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    profile     JSONB DEFAULT '{}',
    created_at  TIMESTAMPTZ DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS users_email_idx ON users(email);
`

async function migrate() {
  await pool.query(SCHEMA)
  console.log('Users table ready.')
}

async function findByEmail(email) {
  const { rows } = await pool.query(
    'SELECT * FROM users WHERE email = $1', [email.toLowerCase()])
  return rows[0] ? _shape(rows[0]) : null
}

async function findById(id) {
  const { rows } = await pool.query('SELECT * FROM users WHERE id = $1', [id])
  return rows[0] ? _shape(rows[0]) : null
}

async function create(user) {
  const { rows } = await pool.query(
    `INSERT INTO users (id, email, password_hash, profile, created_at)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [user.id, user.email.toLowerCase(), user.passwordHash,
     JSON.stringify(user.profile || {}), user.createdAt || new Date().toISOString()])
  return _shape(rows[0])
}

async function updateProfile(id, profile) {
  const { rows } = await pool.query(
    `UPDATE users SET profile = profile || $2 WHERE id = $1 RETURNING *`,
    [id, JSON.stringify(profile)])
  return rows[0] ? _shape(rows[0]) : null
}

function _shape(row) {
  return {
    id: row.id,
    email: row.email,
    passwordHash: row.password_hash,
    profile: row.profile || {},
    createdAt: row.created_at
  }
}

// Run migration if invoked directly
if (require.main === module && process.argv.includes('--migrate')) {
  migrate().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1) })
}

module.exports = { findByEmail, findById, create, updateProfile, migrate }
