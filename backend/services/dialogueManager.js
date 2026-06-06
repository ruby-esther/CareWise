/**
 * Dialogue Manager
 * Decides the next action based on accumulated symptoms and intent.
 * Actions: ask_question | predict | end
 *
 * Rules:
 * - < MIN_SYMPTOMS and intent is report_symptom → ask_question
 * - >= MIN_SYMPTOMS or explicit predict intent  → predict
 * - intent is "end" or turn count too high      → end
 */

const MIN_SYMPTOMS = 3;
const MAX_TURNS = 12;

// Follow-up questions to gather missing symptom dimensions
const FOLLOW_UP_QUESTIONS = [
  "How long have you been experiencing these symptoms?",
  "Do you have a fever or feel unusually warm?",
  "Are you experiencing any chest pain or difficulty breathing?",
  "Do you have nausea, vomiting, or stomach discomfort?",
  "Have you noticed any skin changes like rashes or swelling?",
  "Are you feeling unusually fatigued or weak?",
  "Do you have a headache or any neurological symptoms like dizziness?",
  "Any changes in your urination or bowel habits?",
  "Do you have muscle or joint pain?",
  "Have you had any recent infections, injuries, or illnesses?"
];

/**
 * Decide the next dialogue action.
 * @param {Object} session - current session state
 * @param {Object} nlpResult - output from NLP pipeline
 * @param {Array} accumulatedSymptoms - all symptoms collected so far (including current)
 * @returns {{ action: string, question?: string }}
 */
function decide(session, nlpResult, accumulatedSymptoms = []) {
  const { intent, confidence } = nlpResult;
  // Use accumulated symptoms if provided, otherwise fall back to merging
  const allSymptoms = accumulatedSymptoms.length > 0 
    ? accumulatedSymptoms 
    : mergeSymptoms(session.symptoms || [], nlpResult.symptoms || []);
  const turnCount = session.turnCount || 0;

  // Hard stops
  if (turnCount >= MAX_TURNS) {
    return { action: 'end' };
  }

  // Enough symptoms to predict
  if (allSymptoms.length >= MIN_SYMPTOMS) {
    return { action: 'predict' };
  }

  // User confirming / just chatting but few symptoms
  if (intent === 'confirm' || intent === 'deny') {
    return { action: 'ask_question', question: getNextQuestion(session) };
  }

  // User asking a question (not reporting symptoms)
  if (intent === 'ask_question' && allSymptoms.length < MIN_SYMPTOMS) {
    return { action: 'ask_question', question: getNextQuestion(session) };
  }

  // Default: ask for more info
  return { action: 'ask_question', question: getNextQuestion(session) };
}

function getNextQuestion(session) {
  const asked = session.askedQuestions || [];
  const remaining = FOLLOW_UP_QUESTIONS.filter(q => !asked.includes(q));
  return remaining.length > 0 ? remaining[0] : FOLLOW_UP_QUESTIONS[0];
}

function mergeSymptoms(existing, incoming) {
  const set = new Set([...existing, ...incoming]);
  return Array.from(set);
}

module.exports = { decide, mergeSymptoms, MIN_SYMPTOMS };
