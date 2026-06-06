# CareWise — Deployment Guide

## Local development (recommended first step)

```bash
# 1. Clone and enter project
git clone <your-repo> carewise && cd carewise

# 2. Run the dev bootstrap (installs deps, trains model, starts all 3 services)
bash scripts/start-dev.sh

# Services:
#   http://localhost:5173  — Frontend (React)
#   http://localhost:3001  — Backend  (Express)
#   http://localhost:8000  — AI Service (FastAPI)
```

## Environment variables

### backend/.env (required before first run)
```
PORT=3001
JWT_SECRET=<generate: openssl rand -hex 32>
JWT_EXPIRES_IN=7d
HF_API_KEY=hf_<your huggingface token>
HF_MODEL_ID=mistralai/Mistral-7B-Instruct-v0.1
AI_SERVICE_URL=http://localhost:8000
NODE_ENV=development
```

> Without HF_API_KEY the system still works fully — all LLM responses fall
> back to structured output (prediction + SHAP data formatted as markdown).

### Getting a Hugging Face token
1. Create account at https://huggingface.co
2. Settings → Access Tokens → New token (read permission)
3. Paste as HF_API_KEY

### Recommended free alternative models (faster inference)
- `facebook/blenderbot-400M-distill` — very fast, basic reformatting
- `google/flan-t5-base` — good instruction following, free tier
- `HuggingFaceH4/zephyr-7b-beta` — higher quality (may need PRO)

---

## Docker (all three services)

```bash
# Copy and fill in your secrets
cp backend/.env.example backend/.env
# Edit backend/.env: JWT_SECRET and HF_API_KEY

# Build and start
docker compose up --build

# Frontend:    http://localhost:5173
# Backend:     http://localhost:3001
# AI Service:  http://localhost:8000
```

---

## Production deployment on a VPS (Ubuntu 22.04)

### Prerequisites
```bash
sudo apt update && sudo apt install -y python3 python3-pip nodejs npm nginx certbot
```

### 1. AI Service — systemd
```bash
cd /var/www/carewise/ai_service
pip install -r requirements.txt
python -m spacy download en_core_web_sm
python ml/train.py  # first time only

# /etc/systemd/system/carewise-ai.service
[Unit]
Description=CareWise AI Service
After=network.target

[Service]
User=www-data
WorkingDirectory=/var/www/carewise/ai_service
ExecStart=/usr/local/bin/uvicorn main:app --host 127.0.0.1 --port 8000 --workers 2
Restart=on-failure

[Install]
WantedBy=multi-user.target

sudo systemctl enable --now carewise-ai
```

### 2. Backend — systemd
```bash
cd /var/www/carewise/backend
npm ci --only=production

# /etc/systemd/system/carewise-backend.service
[Unit]
Description=CareWise Backend
After=network.target carewise-ai.service

[Service]
User=www-data
WorkingDirectory=/var/www/carewise/backend
EnvironmentFile=/var/www/carewise/backend/.env
ExecStart=/usr/bin/node server.js
Restart=on-failure

[Install]
WantedBy=multi-user.target

sudo systemctl enable --now carewise-backend
```

### 3. Frontend — build + nginx
```bash
cd /var/www/carewise/frontend
npm ci && npm run build
# Output: dist/

# nginx site config: /etc/nginx/sites-available/carewise
server {
    listen 443 ssl;
    server_name your-domain.com;
    ssl_certificate /etc/letsencrypt/live/your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/your-domain.com/privkey.pem;

    root /var/www/carewise/frontend/dist;
    index index.html;

    location / { try_files $uri $uri/ /index.html; }

    location /auth { proxy_pass http://127.0.0.1:3001; proxy_set_header Host $host; }
    location /chat { proxy_pass http://127.0.0.1:3001; proxy_set_header Host $host; }
    location /session { proxy_pass http://127.0.0.1:3001; proxy_set_header Host $host; }
    location /health { proxy_pass http://127.0.0.1:3001; proxy_set_header Host $host; }
}
server { listen 80; server_name your-domain.com; return 301 https://$host$request_uri; }

sudo ln -s /etc/nginx/sites-available/carewise /etc/nginx/sites-enabled/
sudo certbot --nginx -d your-domain.com
sudo nginx -s reload
```

---

## Scaling to production — recommended upgrades

| Component | Dev (current) | Production recommendation |
|-----------|--------------|--------------------------|
| User store | In-memory Map | PostgreSQL via `pg` + `knex` |
| Session store | In-memory Map | Redis (`ioredis`) |
| Authentication | JWT only | Add refresh tokens |
| ML model | Pickle file | MLflow model registry |
| AI service workers | 1 Uvicorn | 4+ Gunicorn workers |
| Frontend | Vite dev | Nginx static + CDN |
| Secrets | .env file | Vault / AWS Secrets Manager |

### Adding PostgreSQL (user store swap)
```javascript
// backend/services/userStore.js — replace with:
const { Pool } = require('pg')
const pool = new Pool({ connectionString: process.env.DATABASE_URL })

async function findByEmail(email) {
  const { rows } = await pool.query('SELECT * FROM users WHERE email=$1', [email])
  return rows[0] || null
}
// ... etc
```

### Adding Redis (session store swap)
```javascript
// backend/services/sessionStore.js — replace Map with:
const Redis = require('ioredis')
const redis = new Redis(process.env.REDIS_URL)

async function get(id) {
  const data = await redis.get(`session:${id}`)
  return data ? JSON.parse(data) : null
}
async function update(id, patch) {
  const session = await get(id)
  if (!session) return null
  const updated = { ...session, ...patch, updatedAt: new Date().toISOString() }
  await redis.set(`session:${id}`, JSON.stringify(updated), 'EX', 86400)
  return updated
}
```

---

## Running tests

```bash
# Backend unit + integration tests (mocked AI service)
cd backend && npm test

# AI service tests (requires Python deps)
cd ai_service && pytest tests/ -v

# Train the model (required before first run)
cd ai_service && python ml/train.py
```

---

## Using real DDXPlus data

1. Download from https://github.com/mila-iqia/ddxplus
2. Place `release_train_patients.csv` in `ai_service/ml/data/`
3. In `ai_service/ml/train.py`, set `USE_REAL_DATA = True`
4. Re-run `python ml/train.py`

The DDXPlus dataset contains 1.3M patient records across 49 conditions with
structured binary symptom vectors — a direct drop-in for the feature format
CareWise already uses.
