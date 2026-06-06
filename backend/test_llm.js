/**
 * STANDALONE LLM TEST SCRIPT
 */
require('dotenv').config();
const axios = require('axios');

const ollamaUrl = process.env.OLLAMA_URL || 'http://localhost:11434';
const model = process.env.OLLAMA_MODEL || 'llama3:8b';
const url = `${ollamaUrl}/api/generate`;

async function test() {
    console.log(`--- LLM Connection Test ---`);
    console.log(`Target: ${url}`);
    console.log(`Model: ${model}`);

    try {
        const response = await axios.post(
            url,
            { model: model, prompt: "Hello, how are you today?", stream: false },
            { timeout: 10000 }
        );
        console.log(`✅ SUCCESS!`);
        console.log(`Response: "${(response.data.response || '').substring(0, 100)}..."`);
    } catch (err) {
        console.log(`❌ FAILED`);
        console.log(`Status: ${err.response?.status}`);
        console.log(`Data: ${JSON.stringify(err.response?.data)}`);
        console.log(`Message: ${err.message}`);
    }
}

test();
