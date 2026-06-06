# CareWise — Developer Guide

## Table of Contents
1. [Architecture decisions](#architecture-decisions)
2. [Environment variables reference](#environment-variables-reference)
3. [Running locally](#running-locally)
4. [Testing](#testing)
5. [Adding a new condition](#adding-a-new-condition)
6. [Adding a new symptom](#adding-a-new-symptom)
7. [Swapping the LLM](#swapping-the-llm)
8. [Upgrading to production stores](#upgrading-to-production-stores)
9. [API reference](#api-reference)
10. [Security checklist](#security-checklist)
11. [Troubleshooting](#troubleshooting)

---

## Architecture decisions

### Why XGBoost instead of a neural net?
XGBoost is tabular-data-native, trains in seconds on a laptop, produces
calibrated probabilities, and integrates natively with SHAP. A fine-tuned
BERT classifier would score marginally higher on a held-out set but at the
cost of 10× training time, 100× model size, and opaque explanations.
SHAP compatibility is a hard requirement — it is what makes the diagnosis
explainable to the user.

### Why DistilBERT for intent, not a rule engine?
Intent classification needs to be robust to paraphrasing. "I've been
feeling off lately" is `report_symptom`, not `other`. DistilBERT zero-shot
classification handles novel phrasing without a labelled training set.
The rule-based fallback activates automatically if transformers are
unavailable (lightweight deployments).

### Why does the LLM get structured JSON, not raw conversation?
This is the strictest architectural constraint in the system:

  Raw text → LLM → diagnosis  ← FORBIDDEN
  Symptoms → XGBoost → diagnosis → LLM formats it  ← REQUIRED

The LLM cannot modify, re-rank, or second-guess the ML output.
It is a formatting layer. This makes the prediction pipeline:
- Auditable (exact inputs/outputs logged)
- Reproducible (same symptoms → same prediction)
- Debuggable (LLM failure does not affect the diagnosis)

### Why not call the AI service from the frontend?
Security. The AI service has no auth layer — it trusts the backend.
Exposing it to the browser would allow anyone to run unlimited
inference without authentication. All AI service calls are proxied
through the backend which verifies JWT and applies rate limits first.

---

## Environment variables reference

### Backend (`backend/.env`)

| Variable | Required | Default | Description |
|---|---|---|---|
| `JWT_SECRET` | ✓ | — | ≥32 char random string. Generate: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `JWT_EXPIRES_IN` | — | `7d` | Token lifetime. Use `1d` for stricter sessions. |
| `HF_API_KEY` | — | — | Hugging Face token. Without it, LLM falls back to structured output. |
| `HF_MODEL_ID` | — | `mistralai/Mistral-7B-Instruct-v0.1` | Any HF inference-compatible chat model. |
| `AI_SERVICE_URL` | — | `http://localhost:8000` | FastAPI service base URL. |
| `PORT` | — | `3001` | Express listen port. |
| `NODE_ENV` | — | `development` | Set to `production` to enable JSON logging + strict CORS. |
| `FRONTEND_ORIGIN` | — | — | Required in production. E.g. `https://carewise.yourdomain.com` |
| `DATABASE_URL` | — | — | PostgreSQL connection string. Without it, uses in-memory user store. |
| `REDIS_URL` | — | — | Redis connection string. Without it, uses in-memory session store. |

### AI Service (`ai_service/.env`)

| Variable | Default | Description |
|---|---|---|
| `MODEL_PATH` | `./ml/models/xgboost_model.pkl` | Path to trained XGBoost model |
| `SCALER_PATH` | `./ml/models/scaler.pkl` | Path to fitted StandardScaler |
| `ENCODER_PATH` | `./ml/models/label_encoder.pkl` | Path to fitted LabelEncoder |

---

## Running locally

### Prerequisites
- Python 3.10+
- Node.js 18+
- npm 9+

### One-command start
```bash
bash scripts/start-dev.sh
```

This script:
1. Checks prerequisites
2. Copies `.env.example` → `.env` if missing
3. Installs all dependencies
4. Downloads the spaCy `en_core_web_sm` model
5. Trains the XGBoost model if `models/` is empty (~30 seconds)
6. Starts all three services with prefixed log output

### Manual start (three terminals)

**Terminal 1 — AI Service**
```bash
cd ai_service
pip install -r requirements.txt
python -m spacy download en_core_web_sm
python ml/train.py          # first time only
uvicorn main:app --reload --port 8000
```

**Terminal 2 — Backend**
```bash
cd backend
npm install
cp .env.example .env        # edit JWT_SECRET
npm run dev
```

**Terminal 3 — Frontend**
```bash
cd frontend
npm install
npm run dev
# → http://localhost:5173
```

---

## Testing

### Backend
```bash
cd backend

# Unit tests only (no Python needed)
npx jest tests/dialogue.test.js tests/llm.test.js --forceExit

# Integration tests (mocks AI service)
npx jest tests/integration.test.js --forceExit

# All tests
npx jest --forceExit
```

### AI Service
```bash
cd ai_service

# Unit tests (NLP regex, no model needed)
pytest tests/test_pipeline.py -v -k "not TestMLPredictor and not TestSHAP and not TestFull"

# All tests (requires trained model)
python ml/train.py
pytest tests/ -v
```

### What is covered

| Test file | What it tests |
|---|---|
| `tests/dialogue.test.js` | `decide()` action routing, symptom merging, turn limits |
| `tests/llm.test.js` | `buildFallback()` output format and content |
| `tests/auth.test.js` | Register, login, JWT, duplicate email, wrong password |
| `tests/integration.test.js` | Full pipeline: auth → session → 3-turn dialogue → prediction → SHAP → LLM fallback → cross-user isolation → session deletion |
| `tests/test_pipeline.py` | NLP regex, intent rules, negation, symptom extraction |
| `tests/test_api.py` | FastAPI endpoints: health, /nlp/extract, /ml/predict, /ml/explain, /pipeline/full |

---

## Adding a new condition

1. **Add to `CONDITIONS` list** in `ai_service/ml/train.py`
2. **Add symptom profile** to the `profiles` dict:
   ```python
   "Condition Name": {
       "fever": 0.80,
       "cough": 0.60,
       # ...
   }
   ```
3. **Retrain** the model:
   ```bash
   cd ai_service && python ml/train.py
   ```
4. The new condition will automatically appear in predictions and SHAP explanations.
5. No backend or frontend changes needed.

For real DDXPlus data, set `USE_REAL_DATA = True` in `train.py` and place the
dataset CSV at `ai_service/ml/data/release_train_patients.csv`.

---

## Adding a new symptom

1. **Add to `SYMPTOM_LEXICON`** in `ai_service/nlp/pipeline.py`:
   ```python
   SYMPTOM_LEXICON = {
       ...
       "new symptom name",  # exact string, lowercase
   }
   ```
2. **Add to `FEATURES`** list in `ai_service/ml/train.py`:
   ```python
   FEATURES = [
       ...
       "new_symptom_name",  # underscore format
   ]
   ```
3. **Update symptom profiles** for relevant conditions in `train.py`.
4. **Retrain** with `python ml/train.py`.

The symptom lexicon (for NLP extraction) and the feature list (for ML)
are kept separate intentionally — NLP extracts free-text synonyms, ML
uses canonical binary features.

---

## Swapping the LLM

The LLM is called exclusively in `backend/services/llmService.js`.
To swap to a different model or provider, only this file changes.

### OpenAI GPT-4o
```javascript
// In llmService.js, replace callHF() with:
const { OpenAI } = require('openai')
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })

async function callLLM(prompt) {
  const r = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [{ role: 'user', content: prompt }],
    max_tokens: 300,
    temperature: 0.4
  })
  return r.choices[0].message.content.trim()
}
```

### Anthropic Claude
```javascript
const Anthropic = require('@anthropic-ai/sdk')
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })

async function callLLM(prompt) {
  const r = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 300,
    messages: [{ role: 'user', content: prompt }]
  })
  return r.content[0].text
}
```

The rest of `llmService.js` (retry logic, timeout, fallback) stays the same.

### Disabling LLM entirely
Unset `HF_API_KEY` and the service automatically uses structured fallback
on every response. This is the zero-config development default.

---

## Upgrading to production stores

The in-memory stores work for local development and single-instance staging.
For production or multi-instance deployments, use the database adapters.

### PostgreSQL (users)
```bash
# Create database
createdb carewise
psql -U postgres -d carewise -f backend/db/schema.sql

# Set env
DATABASE_URL=postgres://user:pass@localhost:5432/carewise
```

The `userStore.pg.js` adapter activates automatically when `DATABASE_URL` is set.

### Redis (sessions)
```bash
# Run Redis (or use Redis Cloud / Upstash)
docker run -d -p 6379:6379 redis:alpine

# Set env
REDIS_URL=redis://localhost:6379
```

The `sessionStore.redis.js` adapter activates automatically when `REDIS_URL` is set.

Check active adapters on `/health`:
```json
{
  "stores": {
    "sessions": "redis",
    "users": "postgresql"
  }
}
```

---

## API reference

All endpoints except `/health` and `/auth/*` require:
```
Authorization: Bearer <jwt_token>
```

### Auth

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/auth/register` | `{email, password, age?, sex?}` | `{token, user}` |
| POST | `/auth/login` | `{email, password}` | `{token, user}` |
| GET  | `/auth/me` | — | `{id, email, profile}` |
| PATCH| `/auth/profile` | `{age?, sex?}` | `{profile}` |

### Chat

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/chat/start` | — | `{sessionId, message}` |
| POST | `/chat/message` | `{sessionId, text}` | `{action, message, llmSource, structured, session}` |
| GET  | `/chat/session/:id` | — | Full session object |
| GET  | `/chat/sessions` | — | Array of session summaries |

**Response `action` values:**
- `ask_question` — more symptoms needed, `message` contains the follow-up question
- `predict` — prediction complete, `structured.prediction` and `structured.explanation` populated
- `end` — session closed

**Response `llmSource` values:**
- `llm` — Hugging Face API succeeded
- `fallback` — LLM unavailable, structured fallback used

### Session management

| Method | Path | Returns |
|---|---|---|
| GET    | `/session/list` | `{sessions: [...]}` |
| DELETE | `/session/:id`  | `{deleted: true}` |

### Voice

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/voice/transcribe` | Raw audio bytes (`application/octet-stream`) | `{transcript, confidence}` |

### AI Service (internal — not for frontend)

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/nlp/extract` | `{text, conversation_history?, patient_age?, patient_sex?}` | `{symptoms, intent, confidence, entities, negated_symptoms}` |
| POST | `/ml/predict` | `{symptoms, patient_age?, patient_sex?}` | `{prediction, confidence, top_conditions, sufficient_symptoms}` |
| POST | `/ml/explain` | `{symptoms, patient_age?, patient_sex?}` | `{top_features, base_value, predicted_value, summary}` |
| POST | `/pipeline/full` | Same as `/nlp/extract` | Combined `{nlp, prediction, explanation}` |

---

## Security checklist

Before deploying to production:

- [ ] `JWT_SECRET` is ≥32 random bytes, not the example value
- [ ] `NODE_ENV=production` is set
- [ ] `FRONTEND_ORIGIN` is set to your exact domain (no wildcards)
- [ ] `DATABASE_URL` points to a real database (in-memory loses data on restart)
- [ ] `REDIS_URL` points to a real Redis instance
- [ ] AI service port (8000) is NOT exposed publicly — only backend can reach it
- [ ] HTTPS is terminated at load balancer / reverse proxy
- [ ] Rate limits are tuned for your traffic profile
- [ ] HF API key has minimal permissions (inference only)
- [ ] Logs are piped to a log aggregator (Datadog, CloudWatch, etc.)
- [ ] Health check endpoint `/health` is excluded from auth but accessible only from internal network in production
- [ ] Docker images are built from pinned base images (not `latest`)

---

## Troubleshooting

### "Model not loaded" from `/ml/predict`
The XGBoost model hasn't been trained. Run:
```bash
cd ai_service && python ml/train.py
```

### NLP extracts no symptoms
1. Check spaCy is installed: `python -c "import spacy; spacy.load('en_core_web_sm')"`
2. If not: `python -m spacy download en_core_web_sm`
3. The regex fallback will activate automatically if spaCy fails — check logs for `"Using regex fallback"`

### LLM always using fallback
This is expected if `HF_API_KEY` is not set. Set it in `backend/.env` and
the LLM layer will activate. The system is fully functional in fallback mode.

### "AI service unavailable" from `/chat/message`
FastAPI is not running or not reachable at `AI_SERVICE_URL`.
- Check `uvicorn main:app` is running on port 8000
- Check `AI_SERVICE_URL` in `backend/.env` matches
- Check `/health` on both services

### CORS error in browser
Your frontend origin is not in the allowed list. In development, Vite
runs on `http://localhost:5173` which is whitelisted. In production,
set `FRONTEND_ORIGIN=https://your-domain.com` in `backend/.env`.

### JWT expired errors after restarting backend
In-memory store loses all user data on restart. Users need to re-register.
This is expected in development. Set `DATABASE_URL` to persist users.

### Session state lost after backend restart
Same as above — set `REDIS_URL` to persist sessions across restarts.
