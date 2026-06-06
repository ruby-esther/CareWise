/**
 * Environment validator — call once at startup.
 * Fails fast with actionable messages rather than cryptic runtime errors.
 */

const REQUIRED = [
  { key: 'JWT_SECRET', min: 16, message: 'Must be at least 16 characters. Generate with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"' },
];

const OPTIONAL = [
  { key: 'OLLAMA_URL', default: 'http://localhost:11434' },
  { key: 'OLLAMA_MODEL', default: 'llama3:8b' },
  { key: 'AI_SERVICE_URL', default: 'http://localhost:8000' },
  { key: 'PORT', default: '3001' },
];

function validateEnv() {
  const errors = [];
  const warnings = [];

  for (const req of REQUIRED) {
    const val = process.env[req.key];
    if (!val) {
      errors.push(`  ✗ ${req.key} is not set. ${req.message}`);
    } else if (req.min && val.length < req.min) {
      errors.push(`  ✗ ${req.key} is too short (${val.length} chars, need ≥${req.min}). ${req.message}`);
    }
  }

  for (const opt of OPTIONAL) {
    if (!process.env[opt.key]) {
      if (opt.default) {
        process.env[opt.key] = opt.default;
      }
      // Check warnings
      if (opt.warn && !process.env['OLLAMA_URL']) {
        warnings.push(`  ⚠ ${opt.warn}`);
      }
    }
  }

  if (warnings.length > 0) {
    console.warn('\n[carewise] Environment warnings:');
    warnings.forEach(w => console.warn(w));
  }

  if (errors.length > 0) {
    console.error('\n[carewise] FATAL — missing required environment variables:');
    errors.forEach(e => console.error(e));
    console.error('\nCopy backend/.env.example to backend/.env and fill in the values.\n');
    process.exit(1);
  }
}

module.exports = { validateEnv };
