/**
 * LLM Service — Ollama (local inference)
 */
const axios = require('axios');

const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'llama3:8b';
const OLLAMA_ENDPOINT = `${OLLAMA_URL}/api/generate`;
const TIMEOUT_MS = 30000;

function buildPrompt(structured) {
  const { symptoms, prediction, confidence, explanation, nextAction } = structured;
  const symptomsStr = symptoms.join(', ');
  
  // Prompt for Ollama
  return `You are a healthcare assistant. User has reported these symptoms: ${symptomsStr}. 
Based on this, respond with a short, helpful message asking what else you need to know or providing guidance.`;
}

async function callOllama(prompt) {
  console.log(`[LLM] Calling Ollama: ${OLLAMA_ENDPOINT} (model: ${OLLAMA_MODEL})`);
  
  try {
    const response = await axios.post(
      OLLAMA_ENDPOINT,
      {
        model: OLLAMA_MODEL,
        prompt: prompt,
        stream: false
      },
      {
        timeout: TIMEOUT_MS
      }
    );
    // Ollama returns the completion in response field
    const content = (response.data.response || '').trim();
    console.log(`[LLM] Ollama response received (${content.length} chars)`);
    return content;
  } catch (err) {
    console.error(`[LLM] Ollama error: ${err.message}`);
    if (err.response) {
      console.error(`[LLM] Status: ${err.response.status}`);
      if (err.response.data) {
        console.error(`[LLM] Error details:`, typeof err.response.data === 'string' ? err.response.data.substring(0, 200) : JSON.stringify(err.response.data).substring(0, 200));
      }
    } else if (err.code === 'ECONNREFUSED') {
      console.error(`[LLM] Connection refused. Is Ollama running at ${OLLAMA_URL}?`);
    }
    throw err;
  }
}

function buildFallback(structured) {
  const pred = structured.prediction || 'Inconclusive';
  const syms = (structured.symptoms && structured.symptoms.length > 0) ? structured.symptoms.join(', ') : 'none';
  const conf = structured.confidence ? `(confidence: ${Math.round(structured.confidence * 100)}%)` : '';
  
  const header = "I'm having trouble generating a detailed response, so I'm returning the structured assessment instead.";
  let message = '';
  if (structured.nextAction === 'ask_question' && structured.followUpQuestion) {
    message = `${header}\n\nBased on your reported symptoms of ${syms}, I need more information to make an accurate assessment.\n\n${structured.followUpQuestion}`;
  } else if (structured.nextAction === 'predict') {
    message = `${header}\n\nBased on your symptoms (${syms}), the assessment suggests: **${pred}** ${conf}.\n\nPlease note: This is an AI-assisted assessment. Always consult with a qualified healthcare professional for proper diagnosis and treatment.`;
  } else {
    message = `${header}\n\nI've noted your symptoms: ${syms}. ${structured.followUpQuestion || 'Please tell me more about your symptoms.'}`;
  }
  
  return message;
}

async function generateResponse(structured) {
  try {
    const prompt = buildPrompt(structured);
    const text = await callOllama(prompt);
    return { text, source: 'llm' };
  } catch (err) {
    console.error(`[LLM] Falling back to structured response`);
    return { text: buildFallback(structured), source: 'fallback' };
  }
}

module.exports = { generateResponse, buildFallback };
