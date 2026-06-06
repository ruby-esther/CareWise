/**
 * Voice Transcription Route
 * POST /voice/transcribe
 *
 * Accepts: multipart/form-data with audio file (webm/ogg/wav)
 * Returns: { transcript: string, confidence: number }
 *
 * Primary path : Hugging Face Whisper (openai/whisper-large-v3)
 * Fallback     : Returns error with message asking user to type instead
 *
 * Note: The frontend useVoiceInput hook uses Web Speech API directly
 * (browser-side, zero latency). This endpoint is the server-side
 * alternative for browsers that don't support Web Speech API.
 */
const express = require('express');
const axios = require('axios');
const { verifyJWT } = require('../middleware/auth');

const router = express.Router();
const HF_API_KEY = process.env.HF_API_KEY;
const WHISPER_URL = 'https://api-inference.huggingface.co/models/openai/whisper-large-v3';

router.use(verifyJWT);

router.post('/transcribe', async (req, res) => {
  if (!req.headers['content-type']?.includes('application/octet-stream')) {
    return res.status(400).json({ error: 'Send raw audio bytes as application/octet-stream' });
  }

  if (!HF_API_KEY) {
    return res.status(503).json({
      error: 'Voice transcription requires HF_API_KEY. Use the browser microphone (Web Speech API) instead.',
      fallback: 'use_browser_speech'
    });
  }

  const chunks = [];
  req.on('data', chunk => chunks.push(chunk));
  req.on('end', async () => {
    const audioBuffer = Buffer.concat(chunks);
    if (audioBuffer.length > 25 * 1024 * 1024) {
      return res.status(413).json({ error: 'Audio too large (max 25MB)' });
    }

    try {
      const response = await axios.post(WHISPER_URL, audioBuffer, {
        headers: {
          Authorization: `Bearer ${HF_API_KEY}`,
          'Content-Type': 'audio/webm'
        },
        timeout: 15000
      });

      const transcript = response.data?.text || '';
      return res.json({ transcript: transcript.trim(), confidence: 0.9 });
    } catch (err) {
      console.error('[voice] Whisper transcription failed:', err.message);
      return res.status(503).json({
        error: 'Transcription service unavailable. Please type your symptoms instead.',
        fallback: 'use_text_input'
      });
    }
  });
});

module.exports = router;
