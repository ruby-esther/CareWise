from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any

class NLPRequest(BaseModel):
    text: str
    conversation_history: List[Any] = []
    patient_age: Optional[int] = None
    patient_sex: Optional[str] = None

class NLPResponse(BaseModel):
    symptoms: List[str]
    intent: str
    confidence: float
    entities: Optional[List[Dict[str, Any]]] = None
    negated_symptoms: Optional[List[str]] = None

class PredictionRequest(BaseModel):
    symptoms: List[str]
    patient_age: Optional[int] = None
    patient_sex: Optional[str] = None

class PredictionResponse(BaseModel):
    prediction: str
    confidence: float
    top_conditions: Optional[List[Dict[str, Any]]] = None
    sufficient_symptoms: bool = True

class ExplainRequest(BaseModel):
    symptoms: List[str]
    patient_age: Optional[int] = None
    patient_sex: Optional[str] = None

class FeatureImportance(BaseModel):
    feature: str
    importance: float
    direction: str

class ExplainResponse(BaseModel):
    top_features: List[FeatureImportance]
    base_value: Optional[float] = None
    predicted_value: Optional[float] = None
    summary: Optional[str] = None

class HealthResponse(BaseModel):
    status: str
    nlp_ready: bool
    ml_ready: bool
    shap_ready: bool

class GenerateRequest(BaseModel):
    symptoms: List[str]
    prediction: Optional[str] = None
    confidence: Optional[float] = None
    explanation: Optional[str] = None
    next_action: Optional[str] = None
    follow_up_question: Optional[str] = None
    patient_age: Optional[int] = None
    patient_sex: Optional[str] = None

class GenerateResponse(BaseModel):
    text: str
    source: str  # 'llm' or 'fallback'
