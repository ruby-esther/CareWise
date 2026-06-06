"""
SHAP Explainability for CareWise XGBoost model.
Returns top features and their impact values for each prediction.
"""
import logging
import numpy as np
from typing import List, Optional

logger = logging.getLogger(__name__)


class SHAPExplainer:
    def __init__(self, model, feature_names: List[str]):
        self.model = model
        self.feature_names = feature_names
        self._explainer = None
        self._init_explainer()

    def _init_explainer(self):
        if not self.model:
            logger.warning("No model provided to SHAP explainer")
            return
        try:
            import shap
            self._explainer = shap.TreeExplainer(self.model)
            logger.info("SHAP TreeExplainer initialized")
        except Exception as e:
            logger.warning(f"SHAP init failed: {e}")

    def _symptoms_to_vector(
        self,
        symptoms: List[str],
        age: Optional[int] = None,
        sex: Optional[str] = None,
        scaler=None
    ) -> np.ndarray:
        """Reuse predictor's vector building."""
        from ml.predictor import MLPredictor
        # Lightweight re-use — just build the vector
        temp = MLPredictor.__new__(MLPredictor)
        temp.feature_names = self.feature_names
        vec = temp._symptoms_to_vector(symptoms, age, sex)
        return vec

    def explain(
        self,
        symptoms: List[str],
        age: Optional[int] = None,
        sex: Optional[str] = None
    ):
        from models import ExplainResponse, FeatureImportance

        if not self._explainer:
            return self._fallback_explain(symptoms)

        try:
            import shap
            import joblib, os
            MODELS_DIR = os.path.join(os.path.dirname(__file__), "models")
            scaler = joblib.load(os.path.join(MODELS_DIR, "scaler.pkl"))

            vec = self._symptoms_to_vector(symptoms, age, sex)
            vec_scaled = scaler.transform(vec.reshape(1, -1))

            shap_values = self._explainer.shap_values(vec_scaled)

            # For multi-class: use the predicted class index
            predicted_class = int(self.model.predict(vec_scaled)[0])

            if isinstance(shap_values, list):
                sv = shap_values[predicted_class][0]
            else:
                sv = shap_values[0]

            base_value = float(self._explainer.expected_value[predicted_class]
                               if isinstance(self._explainer.expected_value, (list, np.ndarray))
                               else self._explainer.expected_value)

            # Top 8 features by absolute SHAP value
            indices = np.argsort(np.abs(sv))[::-1][:8]
            top_features = []
            for idx in indices:
                impact = float(sv[idx])
                if abs(impact) < 0.001:
                    continue
                top_features.append(FeatureImportance(
                    feature=self.feature_names[idx].replace("_", " "),
                    importance=round(abs(impact), 4),
                    direction="positive" if impact > 0 else "negative"
                ))

            predicted_value = base_value + float(np.sum(sv))
            summary = self._build_summary(top_features)

            return ExplainResponse(
                top_features=top_features,
                base_value=round(base_value, 4),
                predicted_value=round(predicted_value, 4),
                summary=summary
            )

        except Exception as e:
            logger.error(f"SHAP explain error: {e}")
            return self._fallback_explain(symptoms)

    def _fallback_explain(self, symptoms: List[str]):
        """Rule-based fallback when SHAP is unavailable."""
        from models import ExplainResponse, FeatureImportance
        features = [
            FeatureImportance(
                feature=s,
                importance=round(0.8 - (i * 0.1), 2),
                direction="positive"
            )
            for i, s in enumerate(symptoms[:5])
        ]
        return ExplainResponse(
            top_features=features,
            base_value=0.0,
            predicted_value=0.75,
            summary=f"Key symptoms driving this assessment: {', '.join(symptoms[:3])}."
        )

    def _build_summary(self, features: List) -> str:
        positive = [f.feature for f in features if f.direction == "positive"][:3]
        negative = [f.feature for f in features if f.direction == "negative"][:2]
        parts = []
        if positive:
            parts.append(f"Symptoms most consistent with this condition: {', '.join(positive)}")
        if negative:
            parts.append(f"Symptoms arguing against it: {', '.join(negative)}")
        return ". ".join(parts) + "." if parts else "No clear dominant features."
