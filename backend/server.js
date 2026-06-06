/**
 * CareWise Backend Server
 */
require('dotenv').config();
const { validateEnv } = require('./services/envValidator');
validateEnv();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const authRoutes    = require('./routes/auth');
const chatRoutes    = require('./routes/chat');
const sessionRoutes = require('./routes/session');
const voiceRoutes   = require('./routes/voice');
const { logger }    = require('./middleware/logger');

const app  = express();
const PORT = process.env.PORT || 3001;

app.use(helmet());
app.use(cors({
  origin: process.env.NODE_ENV === 'production'
    ? (process.env.FRONTEND_ORIGIN || 'https://your-domain.com')
    : ['http://localhost:5173', 'http://127.0.0.1:5173'],
  credentials: true
}));

const globalLimiter = process.env.NODE_ENV === "test" ? (req,res,next) => next() : rateLimit({ windowMs:15*60*1000, max:100, standardHeaders:true, legacyHeaders:false, message:{error:"Too many requests."} });
const authLimiter   = process.env.NODE_ENV === "test" ? (req,res,next) => next() : rateLimit({ windowMs:15*60*1000, max:10, message:{error:"Too many auth attempts."} });
const voiceLimiter  = rateLimit({ windowMs:60*1000,    max:20,  message:{error:'Voice rate limit exceeded.'} });

app.use(globalLimiter);
app.use(logger);
app.use(express.json({ limit: '10kb' }));

app.use('/auth',    authLimiter,  authRoutes);
app.use('/chat',                  chatRoutes);
app.use('/session',               sessionRoutes);
app.use('/voice',   voiceLimiter, voiceRoutes);

app.get('/health', async (req, res) => {
  let aiOk = false;
  try { const c = require('./services/aiServiceClient'); const h = await c.healthCheck(); aiOk = h.status==='ok'; } catch(_){}
  res.json({
    status:'ok', timestamp:new Date().toISOString(), service:'carewise-backend',
    ai_service: aiOk?'ok':'unreachable',
    stores:{ sessions:process.env.REDIS_URL?'redis':'memory', users:process.env.DATABASE_URL?'postgresql':'memory' }
  });
});

app.use((req,res) => res.status(404).json({ error:`Route not found: ${req.method} ${req.path}` }));
app.use((err,req,res,next) => {
  console.error('[error]', err.message);
  res.status(500).json({ error:'Internal server error', ...(process.env.NODE_ENV!=='production'&&{detail:err.message}) });
});

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`\n✓ CareWise backend :${PORT}`);
    console.log(`  AI service : ${process.env.AI_SERVICE_URL}`);
    console.log(`  Sessions   : ${process.env.REDIS_URL    ? 'Redis'      : 'in-memory'}`);
    console.log(`  Users      : ${process.env.DATABASE_URL ? 'PostgreSQL' : 'in-memory'}`);
    console.log(`  LLM        : ${process.env.OLLAMA_URL ? 'Ollama (' + (process.env.OLLAMA_MODEL || 'llama3:8b') + ')' : 'fallback mode'}\n`);
  });
}

module.exports = app;
