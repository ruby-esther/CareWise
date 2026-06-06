#!/usr/bin/env bash
# CareWise — start all services for local development
set -e

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
info()    { echo -e "${GREEN}[carewise]${NC} $1"; }
warning() { echo -e "${YELLOW}[carewise]${NC} $1"; }
error()   { echo -e "${RED}[carewise]${NC} $1"; exit 1; }

# ── Pre-flight checks ─────────────────────────────────────────────────────
command -v python3 >/dev/null || error "python3 not found"
command -v node    >/dev/null || error "node not found"
command -v npm     >/dev/null || error "npm not found"

# ── Backend .env ──────────────────────────────────────────────────────────
if [ ! -f backend/.env ]; then
  warning "backend/.env not found — copying from .env.example"
  cp backend/.env.example backend/.env
  warning "Edit backend/.env and add your JWT_SECRET and HF_API_KEY"
fi

# ── Install deps ──────────────────────────────────────────────────────────
info "Installing backend dependencies..."
(cd backend && npm install --silent)

info "Installing frontend dependencies..."
(cd frontend && npm install --silent)

info "Installing AI service dependencies..."
(cd ai_service && pip install -r requirements.txt -q)

# ── Download spaCy model ──────────────────────────────────────────────────
info "Checking spaCy model..."
python3 -c "import spacy; spacy.load('en_core_web_sm')" 2>/dev/null || {
  info "Downloading spaCy en_core_web_sm..."
  python3 -m spacy download en_core_web_sm
}

# ── Train ML model if not present ────────────────────────────────────────
if [ ! -f ai_service/ml/models/xgboost_model.pkl ]; then
  info "Training XGBoost model (first run only — takes ~30s)..."
  (cd ai_service && python3 ml/train.py)
fi

# ── Start services ────────────────────────────────────────────────────────
info "Starting CareWise services..."
info "  AI Service → http://localhost:8000"
info "  Backend    → http://localhost:3001"
info "  Frontend   → http://localhost:5173"
echo ""

(cd ai_service && uvicorn main:app --reload --port 8000 2>&1 | sed 's/^/[ai] /') &
AI_PID=$!

sleep 2

(cd backend && npm run dev 2>&1 | sed 's/^/[backend] /') &
BE_PID=$!

sleep 1

(cd frontend && npm run dev 2>&1 | sed 's/^/[frontend] /') &
FE_PID=$!

# ── Trap cleanup ──────────────────────────────────────────────────────────
cleanup() {
  info "Shutting down..."
  kill $AI_PID $BE_PID $FE_PID 2>/dev/null
  wait
  info "All services stopped."
}
trap cleanup EXIT INT TERM

info "All services started. Press Ctrl+C to stop."
wait
