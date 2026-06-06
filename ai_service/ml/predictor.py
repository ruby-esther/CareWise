"""
XGBoost ML Predictor for CareWise
Loads trained model and runs inference on symptom vectors.
"""
import os
import json
import logging
import numpy as np
import joblib
from typing import List, Optional

logger = logging.getLogger(__name__)

MODELS_DIR = os.path.join(os.path.dirname(__file__), "models")

# Minimum symptoms before we attempt a prediction
MIN_SYMPTOMS_FOR_PREDICTION = 2


class MLPredictor:
    def __init__(self):
        self.model = None
        self.scaler = None
        self.label_encoder = None
        self.feature_names: List[str] = []
        self._load()

    def _load(self):
        model_path = os.path.join(MODELS_DIR, "xgboost_model.pkl")
        scaler_path = os.path.join(MODELS_DIR, "scaler.pkl")
        encoder_path = os.path.join(MODELS_DIR, "label_encoder.pkl")
        features_path = os.path.join(MODELS_DIR, "feature_names.json")

        if not all(os.path.exists(p) for p in [model_path, scaler_path, encoder_path]):
            logger.warning("Model files not found. Run ai_service/ml/train.py first.")
            return

        self.model = joblib.load(model_path)
        self.scaler = joblib.load(scaler_path)
        self.label_encoder = joblib.load(encoder_path)

        if os.path.exists(features_path):
            with open(features_path) as f:
                self.feature_names = json.load(f)
        else:
            # Fallback feature list
            from ml.train import FEATURES
            self.feature_names = FEATURES

        logger.info(f"ML model loaded. Features: {len(self.feature_names)}, Classes: {len(self.label_encoder.classes_)}")

    def _symptoms_to_vector(
        self,
        symptoms: List[str],
        age: Optional[int] = None,
        sex: Optional[str] = None
    ) -> np.ndarray:
        """Convert symptom list to feature vector."""
        vec = np.zeros(len(self.feature_names))

        # Normalize symptom names to feature format
        normalized = {
            s.lower().replace(" ", "_").replace("-", "_")
            for s in symptoms
        }
        # Also try original form
        normalized.update({s.lower() for s in symptoms})

        for i, feat in enumerate(self.feature_names):
            if feat in normalized:
                vec[i] = 1.0
            elif feat.replace("_", " ") in {s.lower() for s in symptoms}:
                vec[i] = 1.0

        # Demographics
        if age is not None:
            for feat_name in ["age_group_child", "age_group_adult", "age_group_elderly"]:
                if feat_name in self.feature_names:
                    idx = self.feature_names.index(feat_name)
                    vec[idx] = 0
            if "age_group_child" in self.feature_names and age < 18:
                vec[self.feature_names.index("age_group_child")] = 1
            elif "age_group_adult" in self.feature_names and 18 <= age < 65:
                vec[self.feature_names.index("age_group_adult")] = 1
            elif "age_group_elderly" in self.feature_names and age >= 65:
                vec[self.feature_names.index("age_group_elderly")] = 1

        if sex:
            sex_lower = sex.lower()
            if "sex_male" in self.feature_names:
                vec[self.feature_names.index("sex_male")] = 1 if sex_lower in ("m", "male") else 0
            if "sex_female" in self.feature_names:
                vec[self.feature_names.index("sex_female")] = 1 if sex_lower in ("f", "female") else 0

        return vec

    def predict(
        self,
        symptoms: List[str],
        age: Optional[int] = None,
        sex: Optional[str] = None
    ):
        from models import PredictionResponse

        if not self.model:
            raise RuntimeError("Model not loaded. Run ml/train.py first.")

        sufficient = len(symptoms) >= MIN_SYMPTOMS_FOR_PREDICTION

        vec = self._symptoms_to_vector(symptoms, age, sex)
        vec_scaled = self.scaler.transform(vec.reshape(1, -1))

        # Get probabilities for all classes
        proba = self.model.predict_proba(vec_scaled)[0]
        top_indices = np.argsort(proba)[::-1][:5]

        top_prediction_idx = top_indices[0]
        prediction = self.label_encoder.inverse_transform([top_prediction_idx])[0]

        # Apply confidence calibration to prevent overconfidence
        raw_confidence = float(proba[top_prediction_idx])

        # Cap maximum confidence at 95% and add uncertainty based on symptom count
        # This prevents the model from appearing 100% certain
        max_confidence = 0.95
        symptom_uncertainty = max(0.02, 0.05 / max(1, len(symptoms)))  # More symptoms = less uncertainty

        calibrated_confidence = min(raw_confidence, max_confidence)
        calibrated_confidence = max(calibrated_confidence - symptom_uncertainty, 0.1)  # Minimum 10%

        confidence = calibrated_confidence

        top_conditions = [
            {
                "condition": self.label_encoder.inverse_transform([idx])[0],
                "confidence": min(float(proba[idx]), max_confidence)  # Also cap top conditions
            }
            for idx in top_indices
        ]

        return PredictionResponse(
            prediction=prediction,
            confidence=confidence,
            top_conditions=top_conditions,
            sufficient_symptoms=sufficient
        )
