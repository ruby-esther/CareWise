"""
NLP Pipeline
- spaCy: symptom extraction via NER + pattern matching
- DistilBERT: intent classification (fine-tuned on medical dialogue)
  Falls back to rule-based intent if transformers unavailable.
"""
import os
import re
import logging
from typing import List, Dict, Any, Optional

import requests

logger = logging.getLogger(__name__)

# ─── Symptom lexicon (DDXPlus-aligned) ────────────────────────────────────
SYMPTOM_LEXICON = {
    # Respiratory
    "cough", "coughing", "dry cough", "productive cough",
    "shortness of breath", "difficulty breathing", "dyspnea", "wheezing",
    "chest pain", "chest tightness", "chest pressure",
    "runny nose", "nasal congestion", "stuffy nose", "rhinorrhea",
    "sore throat", "throat pain", "hoarseness",
    # Systemic
    "fever", "high temperature", "chills", "night sweats",
    "fatigue", "tiredness", "weakness", "malaise", "lethargy",
    "weight loss", "weight gain", "loss of appetite", "anorexia",
    # GI
    "nausea", "vomiting", "diarrhea", "constipation",
    "abdominal pain", "stomach pain", "stomach ache", "bloating",
    "heartburn", "acid reflux", "indigestion",
    "blood in stool", "rectal bleeding", "melena",
    # Neurological
    "headache", "migraine", "dizziness", "vertigo",
    "confusion", "memory loss", "numbness", "tingling",
    "seizure", "tremor", "balance problems",
    # Musculoskeletal
    "joint pain", "muscle pain", "back pain", "neck pain",
    "swelling", "stiffness", "arthralgia", "myalgia",
    # Skin
    "rash", "itching", "pruritus", "hives", "urticaria",
    "skin discoloration", "jaundice", "pallor", "cyanosis",
    # Cardiovascular
    "palpitations", "irregular heartbeat", "racing heart",
    "edema", "leg swelling", "ankle swelling",
    # ENT / Eyes
    "ear pain", "hearing loss", "tinnitus",
    "eye pain", "blurred vision", "double vision",
    # Urinary
    "frequent urination", "painful urination", "dysuria",
    "blood in urine", "hematuria", "urinary incontinence",
    # General
    "insomnia", "sleep problems", "anxiety", "depression",
    "bleeding", "bruising", "lymph node swelling"
}

# Multi-word symptoms sorted longest-first for greedy matching
SORTED_SYMPTOMS = sorted(SYMPTOM_LEXICON, key=len, reverse=True)

# Negation cues
NEGATION_CUES = {
    "no", "not", "without", "absence of", "deny", "denies",
    "doesn't have", "don't have", "never had", "no history of",
    "negative for"
}

# Intent patterns
INTENT_PATTERNS = {
    "ask_question": [
        r"\bwhat (is|are|does|should|could|would)\b",
        r"\bwhy (is|am|do|does|would)\b",
        r"\bhow (long|much|many|serious|dangerous|do i)\b",
        r"\bcan (i|you|this|it)\b",
        r"\bshould i\b",
        r"\bis (it|this|that) (normal|serious|dangerous|okay)\b",
    ],
    "confirm": [
        r"\b(yes|yeah|yep|correct|right|exactly|that's right|indeed|affirmative)\b",
    ],
    "deny": [
        r"\b(no|nope|not really|i don't|i don't think|that's wrong|incorrect)\b",
    ],
    "report_symptom": [
        r"\bi (have|had|feel|am feeling|experience|experienced|got|notice|noticed)\b",
        r"\bmy (symptoms?|pain|ache|problem)\b",
        r"\bsuffering from\b",
        r"\bcomplaining of\b",
        r"\bstarted (having|feeling|experiencing)\b",
    ],
}


class NLPPipeline:
    def __init__(self):
        self._nlp = None
        self._intent_classifier = None
        self._load_spacy()
        self._load_intent_classifier()

    def _load_spacy(self):
        try:
            # First check if spacy is importable
            import spacy
            # Try to load the model with a very short timeout approach
            self._nlp = spacy.load("en_core_web_sm", disable=["parser", "lemmatizer"])
            # Add custom symptom ruler
            ruler = self._nlp.add_pipe("entity_ruler", before="ner")
            patterns = [
                {"label": "SYMPTOM", "pattern": symptom}
                for symptom in SORTED_SYMPTOMS[:10]  # Limit patterns for faster loading
            ]
            ruler.add_patterns(patterns)
            logger.info("spaCy loaded with symptom entity ruler")
        except ImportError:
            logger.warning("spaCy not installed. Using regex fallback.")
            self._nlp = None
        except Exception as e:
            logger.warning(f"spaCy failed to load: {e}. Using regex fallback.")
            self._nlp = None

    def _load_intent_classifier(self):
        """
        Configure Ollama or Hugging Face for intent classification.
        Falls back to rule-based if no valid model is available.
        """
        self.ollama_url = os.environ.get("OLLAMA_URL", "http://localhost:11434")
        self.ollama_model = os.environ.get("OLLAMA_MODEL", "llama3:8b")
        self.hf_token = os.getenv("HF_API_KEY")
        self.hf_model = os.environ.get("HF_MODEL", "meta-llama/Llama-3.2-1B-Instruct")

        if self._is_ollama_available():
            self._intent_classifier = "ollama"
            logger.info(f"Ollama intent classifier configured: {self.ollama_model} at {self.ollama_url}")
            return

        if not self.hf_token:
            logger.warning("No valid HF_API_KEY set. Using rule-based intent classification.")
            self._intent_classifier = None
            return

        self._intent_classifier = "huggingface"
        logger.info(f"Hugging Face intent classifier configured: {self.hf_model} via API")

    def _is_ollama_available(self) -> bool:
        try:
            health_url = f"{self.ollama_url}/api/health"
            response = requests.get(health_url, timeout=5)
            return response.status_code == 200
        except Exception:
            return False

    def _extract_symptoms_spacy(self, text: str) -> tuple[List[str], List[str]]:
        """Extract symptoms and negated symptoms using spaCy."""
        doc = self._nlp(text.lower())
        symptoms = []
        negated = []

        for ent in doc.ents:
            if ent.label_ == "SYMPTOM":
                symptom = ent.text.strip()
                # Check for negation in preceding tokens
                preceding = doc[max(0, ent.start - 4): ent.start]
                negation_found = any(
                    tok.text.lower() in NEGATION_CUES
                    or (tok.text.lower() == "no" and tok.head == doc[ent.start])
                    for tok in preceding
                )
                if negation_found:
                    negated.append(symptom)
                else:
                    symptoms.append(symptom)

        return list(set(symptoms)), list(set(negated))

    def _extract_symptoms_regex(self, text: str) -> tuple[List[str], List[str]]:
        """Fallback regex-based symptom extraction."""
        text_lower = text.lower()
        symptoms = []
        negated = []

        for symptom in SORTED_SYMPTOMS:
            if symptom in text_lower:
                # Simple negation check: look 30 chars before the match
                idx = text_lower.find(symptom)
                context = text_lower[max(0, idx - 15):idx]
                is_negated = any(neg in context for neg in NEGATION_CUES)
                if is_negated:
                    negated.append(symptom)
                else:
                    symptoms.append(symptom)

        return list(set(symptoms)), list(set(negated))

    def _classify_intent(self, text: str) -> tuple[str, float]:
        """Classify user intent."""
        if self._intent_classifier == "ollama":
            try:
                intent = self._classify_intent_ollama(text)
                if intent:
                    return intent, 0.8
            except Exception as e:
                logger.warning(f"Ollama intent classification failed: {e}")

        if self._intent_classifier == "huggingface":
            try:
                from huggingface_hub import InferenceClient
                client = InferenceClient(model=self.hf_model, token=self.hf_token)
                prompt = (
                    f"Classify the intent of the following user message into exactly ONE of "
                    f"these categories: 'report_symptom', 'ask_question', 'confirm', 'deny', 'other'.\n"
                    f"Message: '{text}'\n"
                    f"Output ONLY the category name."
                )
                messages = [{"role": "user", "content": prompt}]
                response = client.chat_completion(messages=messages, max_tokens=10)
                intent = response.choices[0].message.content.strip().lower()

                valid_intents = ["report_symptom", "ask_question", "confirm", "deny", "other"]
                for vi in valid_intents:
                    if vi in intent:
                        return vi, 0.8
            except Exception as e:
                logger.warning(f"Hugging Face API classification failed: {e}")

        # Rule-based fallback
        text_lower = text.lower()
        for intent, patterns in INTENT_PATTERNS.items():
            for pattern in patterns:
                if re.search(pattern, text_lower):
                    return intent, 0.75
        return "other", 0.5

    def _classify_intent_ollama(self, text: str) -> Optional[str]:
        prompt = (
            f"Classify the intent of the following user message into exactly ONE of "
            f"these categories: report_symptom, ask_question, confirm, deny, other. "
            f"Answer only with one category name.\nMessage: {text}"
        )
        payload = {
            "model": self.ollama_model,
            "prompt": prompt,
            "max_tokens": 20,
            "temperature": 0.0,
            "stream": False
        }
        response = requests.post(
            f"{self.ollama_url}/api/generate",
            json=payload,
            timeout=15
        )
        response.raise_for_status()
        data = response.json()
        intent_text = None
        if isinstance(data.get("response"), str):
            intent_text = data["response"]
        else:
            intent_text = data.get("response") or ""

        if not intent_text and data.get("results"):
            result = data["results"][0]
            if isinstance(result, dict) and result.get("content"):
                content = result["content"]
                if isinstance(content, list):
                    intent_text = "".join(item.get("text", "") for item in content if isinstance(item, dict))
                elif isinstance(content, str):
                    intent_text = content

        intent_text = (intent_text or "").strip().lower()
        valid_intents = ["report_symptom", "ask_question", "confirm", "deny", "other"]
        for vi in valid_intents:
            if vi in intent_text:
                return vi
        return None

    def process(
        self,
        text: str,
        conversation_history: List[Dict[str, str]] = None
    ):
        """Full NLP processing pipeline."""
        from models import NLPResponse

        # Extract symptoms
        if self._nlp:
            symptoms, negated = self._extract_symptoms_spacy(text)
        else:
            symptoms, negated = self._extract_symptoms_regex(text)

        # Augment with conversation history context
        if conversation_history:
            history_text = " ".join(
                turn.get("content", "") for turn in conversation_history
                if turn.get("role") == "user"
            )
            if history_text:
                if self._nlp:
                    hist_symptoms, hist_negated = self._extract_symptoms_spacy(history_text)
                else:
                    hist_symptoms, hist_negated = self._extract_symptoms_regex(history_text)
                # Merge: current turn takes priority, add history symptoms not negated
                for s in hist_symptoms:
                    if s not in symptoms and s not in negated:
                        symptoms.append(s)

        # Classify intent
        intent, confidence = self._classify_intent(text)

        # Build entity list for rich response
        entities = [{"text": s, "label": "SYMPTOM", "negated": False} for s in symptoms]
        entities += [{"text": s, "label": "SYMPTOM", "negated": True} for s in negated]

        return NLPResponse(
            symptoms=symptoms,
            intent=intent,
            confidence=confidence,
            entities=entities,
            negated_symptoms=negated
        )
