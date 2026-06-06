<<<<<<< HEAD
# CareWise — AI-Powered Healthcare Assistant

## Architecture Overview

```
┌─────────────────────────────────────────────────────────┐
│  Frontend (React + Vite)  :5173                          │
│  Login UI │ Voice/Text UI │ SHAP Visualization           │
└───────────────────┬─────────────────────────────────────┘
                    │ HTTPS + JWT
┌───────────────────▼─────────────────────────────────────┐
│  Backend (Node.js + Express)  :3001                      │
│  Auth │ Session │ Dialogue Manager │ LLM Proxy           │
└──────────┬────────────────────────┬────────────────────--┘
           │ REST                   │ REST
┌──────────▼──────────┐   ┌────────▼────────────────────-─┐
│  AI Service (FastAPI)│   │  Hugging Face Inference API   │
│  :8000               │   │  (LLM - communication only)   │
│  spaCy + DistilBERT  │   └──────────────────────────────-┘
│  XGBoost + SHAP      │
└─────────────────────┘
```

## Services

| Service | Port | Tech |
|---------|------|------|
| Frontend | 5173 | React + Vite |
| Backend | 3001 | Node.js + Express |
| AI Service | 8000 | FastAPI (Python) |

## Quick Start

### Prerequisites
- Node.js 18+
- Python 3.10+
- npm / pip

### 1. AI Service (FastAPI)
```bash
cd ai_service
pip install -r requirements.txt
python -m spacy download en_core_web_sm
uvicorn main:app --reload --port 8000
```

### 2. Backend (Express)
```bash
cd backend
npm install
cp .env.example .env   # fill in JWT_SECRET and HF_API_KEY
npm run dev
```

### 3. Frontend (React)
```bash
cd frontend
npm install
npm run dev
```

### 4. Train ML Model (first time)
```bash
cd ai_service
python ml/train.py   # uses synthetic DDXPlus-style data
```

## Environment Variables

### Backend `.env`
```
PORT=3001
JWT_SECRET=your_super_secret_key_here
OLLAMA_URL=http://localhost:11434
OLLAMA_MODEL=llama3:8b
AI_SERVICE_URL=http://localhost:8000
NODE_ENV=development
```

### AI Service `.env`
```
MODEL_PATH=./ml/models/xgboost_model.pkl
SCALER_PATH=./ml/models/scaler.pkl
ENCODER_PATH=./ml/models/label_encoder.pkl
```

## Security Rules
- JWT required on ALL protected endpoints
- Passwords hashed with bcrypt (12 rounds)
- No sensitive user data sent to LLM
- Rate limiting: 100 req/15min globally, 10 req/15min on /auth
- LLM called exclusively from backend — never from frontend

## Pipeline Flow
1. User sends text/voice input → Frontend
2. Frontend → Backend (JWT verified)
3. Backend → AI Service: NLP extraction
4. Backend Dialogue Manager decides: ask_question | predict | end
5. If predict → Backend → AI Service: XGBoost prediction + SHAP
6. Backend → Ollama (local LLM): structured JSON → human response (async, non-blocking)
7. If LLM fails: fallback to structured output

## Dataset
DDXPlus-style structured symptom dataset. See `ai_service/ml/train.py` for
synthetic data generation and real DDXPlus integration instructions.
=======
# CareWise
CareWise – a smart healthcare support system using AI.
>>>>>>> 7b6c6a1a51496ccaca1e91d864487c97872e5f4c
