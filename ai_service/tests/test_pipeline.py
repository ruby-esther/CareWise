"""
CareWise AI Service Tests
Run: pytest ai_service/tests/ -v
"""
import pytest
from fastapi.testclient import TestClient
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))


# ── NLP Pipeline tests (unit, no model required) ────────────────────────────
class TestNLPRegexFallback:
    """Tests for the regex-based symptom extraction fallback."""

    def setup_method(self):
        from nlp.pipeline import NLPPipeline
        self.pipeline = NLPPipeline.__new__(NLPPipeline)
        self.pipeline._nlp = None
        self.pipeline._intent_classifier = None

    def test_extracts_single_symptom(self):
        symptoms, _ = self.pipeline._extract_symptoms_regex("I have a fever")
        assert "fever" in symptoms

    def test_extracts_multiple_symptoms(self):
        symptoms, _ = self.pipeline._extract_symptoms_regex("I have fever, cough and headache")
        assert len(symptoms) >= 2

    def test_detects_negation(self):
        symptoms, negated = self.pipeline._extract_symptoms_regex("I have no fever but I do have cough")
        assert "cough" in symptoms
        assert "fever" in negated

    def test_intent_rule_based_report(self):
        intent, conf = self.pipeline._classify_intent("I have been experiencing chest pain")
        assert intent == "report_symptom"
        assert conf > 0

    def test_intent_rule_based_question(self):
        intent, conf = self.pipeline._classify_intent("What is the cause of my symptoms?")
        assert intent == "ask_question"

    def test_intent_confirm(self):
        intent, conf = self.pipeline._classify_intent("Yes, that's correct")
        assert intent == "confirm"

    def test_intent_deny(self):
        intent, conf = self.pipeline._classify_intent("No, I don't have that")
        assert intent == "deny"

    def test_full_process(self):
        result = self.pipeline.process("I have fever and cough but no headache")
        assert "fever" in result.symptoms
        assert "cough" in result.symptoms
        assert result.negated_symptoms is not None
        assert "headache" in result.negated_symptoms


# ── Dialogue Manager tests ───────────────────────────────────────────────────
class TestDialogueManagerLogic:
    def test_min_symptoms_constant(self):
        """Imported from backend — here we test the Python equivalent."""
        MIN = 3
        symptoms_few = ["fever"]
        symptoms_enough = ["fever", "cough", "fatigue"]
        assert len(symptoms_few) < MIN
        assert len(symptoms_enough) >= MIN


# ── ML Model tests (require trained model) ──────────────────────────────────
class TestMLPredictor:
    def setup_method(self):
        from ml.predictor import MLPredictor
        self.predictor = MLPredictor()

    def test_model_loaded(self):
        # Model may not be trained yet in CI — skip gracefully
        if self.predictor.model is None:
            pytest.skip("Model not trained — run ml/train.py first")

    def test_predict_returns_response(self):
        if self.predictor.model is None:
            pytest.skip("Model not trained")
        result = self.predictor.predict(["fever", "cough", "fatigue"])
        assert result.prediction is not None
        assert 0 <= result.confidence <= 1
        assert len(result.top_conditions) > 0

    def test_predict_with_demographics(self):
        if self.predictor.model is None:
            pytest.skip("Model not trained")
        result = self.predictor.predict(["fever", "cough", "runny nose"], age=25, sex="F")
        assert result.prediction is not None

    def test_insufficient_symptoms_flag(self):
        if self.predictor.model is None:
            pytest.skip("Model not trained")
        result = self.predictor.predict(["fever"])
        assert result.sufficient_symptoms is False

    def test_sufficient_symptoms_flag(self):
        if self.predictor.model is None:
            pytest.skip("Model not trained")
        result = self.predictor.predict(["fever", "cough", "fatigue"])
        assert result.sufficient_symptoms is True

    def test_vector_shape(self):
        if not self.predictor.feature_names:
            pytest.skip("Model not trained")
        import numpy as np
        vec = self.predictor._symptoms_to_vector(["fever", "cough"])
        assert vec.shape[0] == len(self.predictor.feature_names)
        assert vec[self.predictor.feature_names.index("fever")] == 1.0


# ── SHAP Explainer tests ─────────────────────────────────────────────────────
class TestSHAPExplainer:
    def setup_method(self):
        from ml.predictor import MLPredictor
        from ml.explainer import SHAPExplainer
        predictor = MLPredictor()
        if predictor.model:
            self.explainer = SHAPExplainer(predictor.model, predictor.feature_names)
        else:
            self.explainer = None

    def test_explain_returns_features(self):
        if not self.explainer:
            pytest.skip("Model not trained")
        result = self.explainer.explain(["fever", "cough", "fatigue"])
        assert len(result.top_features) > 0

    def test_fallback_explain(self):
        from ml.explainer import SHAPExplainer
        exp = SHAPExplainer.__new__(SHAPExplainer)
        exp._explainer = None
        exp.model = None
        exp.feature_names = []
        result = exp._fallback_explain(["fever", "cough"])
        assert result.top_features[0].feature == "fever"
