import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from models import (
    NLPRequest, NLPResponse,
    PredictionRequest, PredictionResponse,
    ExplainRequest, ExplainResponse,
    GenerateRequest, GenerateResponse,
    HealthResponse
)
from nlp.pipeline import NLPPipeline
from ml.predictor import MLPredictor
from ml.explainer import SHAPExplainer
from generator import generate_response

# ─── Setup ───────────────────────────────────────────────────────────────────

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

nlp_pipeline = None
ml_predictor = None
shap_explainer = None
response_generator = None

@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Startup: Load all heavy models once.
    """
    global nlp_pipeline, ml_predictor, shap_explainer, response_generator
    
    logger.info("Loading NLP pipeline...")
    nlp_pipeline = NLPPipeline()
    
    logger.info("Loading ML predictor...")
    ml_predictor = MLPredictor()
    
    logger.info("Loading SHAP explainer...")
    shap_explainer = SHAPExplainer(ml_predictor.model, ml_predictor.feature_names)
    
    logger.info("Response generator ready (Ollama-based)")
    response_generator = True
    
    yield
    # Cleanup on shutdown if needed

app = FastAPI(
    title="CareWise AI Service",
    description="Medical NLP & ML Inference Service",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Routes ──────────────────────────────────────────────────────────────────

@app.get("/health", response_model=HealthResponse)
async def health():
    return HealthResponse(
        status="ok",
        nlp_ready=nlp_pipeline is not None,
        ml_ready=ml_predictor is not None,
        shap_ready=shap_explainer is not None
    )

@app.post("/nlp/extract", response_model=NLPResponse)
async def extract_nlp(req: NLPRequest):
    if not nlp_pipeline:
        raise HTTPException(503, "NLP pipeline not ready")
    try:
        result = nlp_pipeline.process(req.text, req.conversation_history)
        return result
    except Exception as e:
        logger.error(f"NLP error: {e}")
        raise HTTPException(500, str(e))

@app.post("/ml/predict", response_model=PredictionResponse)
async def predict(req: PredictionRequest):
    if not ml_predictor:
        raise HTTPException(503, "ML predictor not ready")
    try:
        result = ml_predictor.predict(req.symptoms, req.patient_age, req.patient_sex)
        return result
    except Exception as e:
        logger.error(f"Prediction error: {e}")
        raise HTTPException(500, str(e))

@app.post("/ml/explain", response_model=ExplainResponse)
async def explain(req: ExplainRequest):
    if not shap_explainer:
        raise HTTPException(503, "SHAP explainer not ready")
    try:
        result = shap_explainer.explain(req.symptoms, req.patient_age, req.patient_sex)
        return result
    except Exception as e:
        logger.error(f"SHAP error: {e}")
        raise HTTPException(500, str(e))

@app.post("/generate", response_model=GenerateResponse)
async def generate(req: GenerateRequest):
    if not response_generator:
        raise HTTPException(503, "Response generator not ready")
    try:
        structured = req.dict()
        result = generate_response(structured)
        return GenerateResponse(**result)
    except Exception as e:
        logger.error(f"Generation error: {e}")
        raise HTTPException(500, str(e))

@app.post("/pipeline/full")
async def full_pipeline(req: NLPRequest):
    if not all([nlp_pipeline, ml_predictor, shap_explainer]):
        raise HTTPException(503, "Pipeline not fully initialized")
    try:
        nlp_result = nlp_pipeline.process(req.text, req.conversation_history)
        pred_result = ml_predictor.predict(
            nlp_result.symptoms,
            getattr(req, 'patient_age', None),
            getattr(req, 'patient_sex', None)
        )
        explain_result = shap_explainer.explain(
            nlp_result.symptoms,
            getattr(req, 'patient_age', None),
            getattr(req, 'patient_sex', None)
        )
        return {
            "nlp": nlp_result,
            "prediction": pred_result,
            "explanation": explain_result
        }
    except Exception as e:
        logger.error(f"Pipeline error: {e}")
        raise HTTPException(500, str(e))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
