/**
 * AI Service Client
 */
const axios = require('axios');

const AI_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

const client = axios.create({
  baseURL: AI_URL,
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' }
});

async function extractNLP({ text, conversationHistory = [] }) {
  const { data } = await client.post('/nlp/extract', {
    text,
    conversation_history: conversationHistory
  });
  return data;
}

async function predict({ symptoms, patientAge, patientSex }) {
  const { data } = await client.post('/ml/predict', {
    symptoms,
    patient_age: patientAge,
    patient_sex: patientSex
  });
  return data;
}

async function explain({ symptoms, patientAge, patientSex }) {
  const { data } = await client.post('/ml/explain', {
    symptoms,
    patient_age: patientAge,
    patient_sex: patientSex
  });
  return data;
}

async function healthCheck() {
  const { data } = await client.get('/health');
  return data;
}

module.exports = { extractNLP, predict, explain, healthCheck };
