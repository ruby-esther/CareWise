"""
Response Generator — Ollama (local inference) with structured fallback
"""
import os
import logging
import requests
from typing import Dict, Any, Optional

logger = logging.getLogger(__name__)

OLLAMA_URL = os.environ.get("OLLAMA_URL", "http://localhost:11434")
OLLAMA_MODEL = os.environ.get("OLLAMA_MODEL", "llama3:8b")
TIMEOUT_MS = 30000

def build_prompt(structured: Dict[str, Any]) -> str:
    """Build prompt for Ollama based on structured data."""
    symptoms = structured.get("symptoms", [])
    prediction = structured.get("prediction", "")
    confidence = structured.get("confidence", 0.0)
    explanation = structured.get("explanation", "")
    next_action = structured.get("next_action", "")
    follow_up_question = structured.get("follow_up_question", "")
    patient_age = structured.get("patient_age")
    patient_sex = structured.get("patient_sex")

    symptoms_str = ", ".join(symptoms) if symptoms else "none reported"

    # Build context
    context_parts = []
    if patient_age and patient_sex:
        context_parts.append(f"Patient is a {patient_age}-year-old {patient_sex}.")
    elif patient_age:
        context_parts.append(f"Patient is {patient_age} years old.")
    elif patient_sex:
        context_parts.append(f"Patient is {patient_sex}.")

    context = " ".join(context_parts) if context_parts else ""

    # Build prompt based on next action
    if next_action == "ask_question" and follow_up_question:
        prompt = f"""You are a healthcare assistant. {context}
User has reported these symptoms: {symptoms_str}.

You need to ask a follow-up question to gather more information. The suggested question is: "{follow_up_question}"

Respond with a natural, empathetic message that asks this question and provides brief reassurance."""
    elif next_action == "predict" and prediction:
        conf_pct = int(confidence * 100) if confidence else 0
        prompt = f"""You are a healthcare assistant. {context}
User has reported these symptoms: {symptoms_str}.

Based on the assessment, the most likely condition is: {prediction} (confidence: {conf_pct}%).

{explanation if explanation else ''}

Provide a brief, helpful response that:
1. Acknowledges the symptoms
2. Shares the assessment
3. Emphasizes this is not a diagnosis
4. Recommends consulting a healthcare professional
5. Offers to answer questions"""
    else:
        prompt = f"""You are a healthcare assistant. {context}
User has reported these symptoms: {symptoms_str}.

{explanation if explanation else ''}

Provide a helpful, empathetic response that acknowledges their symptoms and asks what else you can help with."""

    return prompt

def call_ollama(prompt: str) -> str:
    """Call Ollama API for response generation."""
    logger.info(f"Calling Ollama: {OLLAMA_URL}/api/generate (model: {OLLAMA_MODEL})")

    try:
        response = requests.post(
            f"{OLLAMA_URL}/api/generate",
            json={
                "model": OLLAMA_MODEL,
                "prompt": prompt,
                "stream": False,
                "options": {
                    "temperature": 0.7,
                    "top_p": 0.9,
                    "max_tokens": 500
                }
            },
            timeout=TIMEOUT_MS / 1000
        )
        response.raise_for_status()

        data = response.json()
        content = (data.get("response") or "").strip()
        logger.info(f"Ollama response received ({len(content)} chars)")
        return content

    except requests.exceptions.RequestException as e:
        logger.error(f"Ollama error: {e}")
        if hasattr(e, 'response') and e.response:
            logger.error(f"Status: {e.response.status_code}")
        raise

def build_fallback(structured: Dict[str, Any]) -> str:
    """Build structured fallback response when Ollama fails."""
    prediction = structured.get("prediction", "Inconclusive")
    symptoms = structured.get("symptoms", [])
    confidence = structured.get("confidence", 0.0)
    next_action = structured.get("next_action", "")
    follow_up_question = structured.get("follow_up_question", "")
    patient_age = structured.get("patient_age")
    patient_sex = structured.get("patient_sex")

    symptoms_str = ", ".join(symptoms) if symptoms else "none"
    conf_str = f" (confidence: {int(confidence * 100)}%)" if confidence else ""

    header = "I'm having trouble generating a detailed response, so I'm providing a structured assessment instead."

    context = ""
    if patient_age and patient_sex:
        context = f" For a {patient_age}-year-old {patient_sex}:"
    elif patient_age:
        context = f" For a {patient_age}-year-old patient:"
    elif patient_sex:
        context = f" For a {patient_sex} patient:"

    if next_action == "ask_question" and follow_up_question:
        message = f"""{header}

Based on your reported symptoms of {symptoms_str},{context} I need more information to make an accurate assessment.

{follow_up_question}"""
    elif next_action == "predict":
        message = f"""{header}

Based on your symptoms ({symptoms_str}),{context} the assessment suggests: **{prediction}**{conf_str}.

Please note: This is an AI-assisted assessment. Always consult with a qualified healthcare professional for proper diagnosis and treatment."""
    else:
        question = follow_up_question or "Please tell me more about your symptoms or how you're feeling."
        message = f"""{header}

I've noted your symptoms: {symptoms_str}.{context} {question}"""

    return message

def generate_response(structured: Dict[str, Any]) -> Dict[str, str]:
    """Generate response using Ollama with structured fallback."""
    try:
        prompt = build_prompt(structured)
        text = call_ollama(prompt)
        return {"text": text, "source": "llm"}
    except Exception as e:
        logger.error(f"Falling back to structured response: {e}")
        return {"text": build_fallback(structured), "source": "fallback"}