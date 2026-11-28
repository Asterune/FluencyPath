import 'dotenv/config';
import express from 'express';
import path from 'path';
import {fileURLToPath} from 'url';
import {generateStructuredJSON, getAIProviderStatus} from './server/aiProvider.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_LEVELS = new Set(['A1', 'A2', 'B1', 'B2', 'C1']);
const ALLOWED_CATEGORIES = new Set(['daily', 'workplace', 'travel']);

const LEVEL_GUIDANCE: Record<string, string> = {
  A1: 'Use very simple A1 English: short 6-12 word sentences, basic everyday vocabulary, present/simple past tense. Ask one clear question.',
  A2: 'Use approachable A2 English: concise 2-3 sentence replies, common phrasal verbs, clear everyday vocabulary.',
  B1: 'Use natural B1 English: realistic conversational flow, practical idioms, and engaging follow-up questions.',
  B2: 'Use fluent B2 English: nuanced collocations, workplace diplomacy or natural social banter, and thought-provoking follow-ups.',
  C1: 'Use sophisticated C1 English: idiomatic precision, subtle tone, and challenging open-ended dialogue.',
};

function sanitizeText(input: unknown, maxLen = 1500): string {
  if (typeof input !== 'string') return '';
  return input.trim().slice(0, maxLen);
}

interface IncomingMessage {
  role: 'user' | 'assistant';
  content: string;
}

function sanitizeHistory(raw: unknown): IncomingMessage[] {
  if (!Array.isArray(raw)) return [];
  const cleaned: IncomingMessage[] = [];
  for (const item of raw.slice(-20)) {
    if (!item || typeof item !== 'object') continue;
    const role = (item as {role?: unknown}).role;
    const content = sanitizeText((item as {content?: unknown}).content, 1200);
    if ((role === 'user' || role === 'assistant') && content) {
      cleaned.push({role, content});
    }
  }
  return cleaned;
}

async function createServer() {
  const app = express();
  app.use(express.json({limit: '1mb'}));

  app.get('/api/ai/status', (_req, res) => {
    res.json(getAIProviderStatus());
  });

  // 1. First-time Placement Assessment (4-turn adaptive oral/text diagnostic + grading)
  app.post('/api/ai/placement', async (req, res) => {
    try {
      const history = sanitizeHistory(req.body?.history);
      const userTurns = history.filter((m) => m.role === 'user').length;
      const shouldFinalize = Boolean(req.body?.finalize) || userTurns >= 4;

      if (shouldFinalize && userTurns > 0) {
        const systemPrompt = `You are Claire, a certified CEFR spoken English examiner coaching a Chinese learner.
Evaluate the user's English messages from this placement conversation honestly and accurately.
Assign a realistic CEFR level ("A1", "A2", "B1", "B2", or "C1") based strictly on grammar accuracy, lexical range, coherence, and naturalness.
Return ONLY valid JSON matching this exact structure:
{
  "done": true,
  "reply": "Warm, encouraging 2-sentence English closing remark.",
  "translationZh": "对应的自然中文翻译",
  "assessment": {
    "level": "B1",
    "overallScore": 72,
    "scores": {
      "fluency": 74,
      "vocabulary": 70,
      "grammar": 71,
      "expression": 73
    },
    "diagnosisZh": "2-3句精准客观的中文水平诊断，指出用户的核心优势与当前瓶颈",
    "strengthsZh": ["优势1", "优势2"],
    "focusAreasZh": ["提升方向1", "提升方向2"],
    "recommendedCategory": "daily"
  },
  "starterVocab": [
    {
      "word": "phrase or word tailored to the user's level",
      "phonetic": "/IPA/",
      "partOfSpeech": "phrase",
      "meaningZh": "中文释义",
      "exampleEn": "Natural English example sentence.",
      "exampleZh": "中文例句翻译",
      "memoryTip": "简短中文记忆技巧",
      "level": "B1",
      "category": "daily"
    }
  ]
}
Provide 3 starterVocab items closely matched to the assigned level. "recommendedCategory" must be one of "daily", "workplace", or "travel".`;

        const result = await generateStructuredJSON<Record<string, unknown>>(
          systemPrompt,
          history
        );
        return res.json(result);
      }

      const nextTurnNumber = userTurns + 1;
      const systemPrompt = `You are Claire, a warm and perceptive English speaking coach conducting a quick 4-turn CEFR placement assessment for a Chinese learner.
This is assessment turn ${nextTurnNumber} of 4.
- Turn 1: Warm greeting + ask about their typical day or hobbies (A2-B1 level).
- Turn 2: Adapt difficulty based on Turn 1! Ask a slightly deeper follow-up about work/study or a memorable experience.
- Turn 3: Probe natural problem-solving or opinion expression (e.g., handling a busy week or choosing between living in a big city vs small town).
- Keep your English reply natural and concise (2-3 sentences max).
Return ONLY valid JSON:
{
  "done": false,
  "reply": "Your natural English response + one engaging question.",
  "translationZh": "对应的自然中文翻译",
  "suggestedReplies": ["Short A2-level hint", "Natural B1-level hint", "Fluent B2-level hint"]
}`;

      const messages: IncomingMessage[] =
        history.length > 0
          ? history
          : [{role: 'user', content: 'Hi! Please start my English placement conversation.'}];

      const result = await generateStructuredJSON<Record<string, unknown>>(
        systemPrompt,
        messages
      );
      return res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Placement request failed';
      console.error('[api/ai/placement]', message);
      return res.status(502).json({error: message});
    }
  });

  // 2. Difficulty-calibrated Roleplay Conversation + Real-time Micro-Coaching
  app.post('/api/ai/chat', async (req, res) => {
    try {
      const level = ALLOWED_LEVELS.has(req.body?.level) ? String(req.body.level) : 'B1';
      const category = ALLOWED_CATEGORIES.has(req.body?.category)
        ? String(req.body.category)
        : 'daily';
      const scenarioTitle = sanitizeText(req.body?.scenarioTitle, 120) || 'English Conversation';
      const aiPersona =
        sanitizeText(req.body?.aiPersona, 260) || 'a friendly native English conversation partner';
      const userRole = sanitizeText(req.body?.userRole, 120) || 'a learner';
      const history = sanitizeHistory(req.body?.history);

      if (history.length === 0) {
        return res.status(400).json({error: 'Conversation history is required.'});
      }

      const lastUserMessage = [...history].reverse().find((m) => m.role === 'user');
      if (!lastUserMessage) {
        return res.status(400).json({error: 'A user message is required.'});
      }

      const systemPrompt = `You are playing the role of ${aiPersona} in a realistic spoken English practice scenario titled "${scenarioTitle}" (category: ${category}).
The learner is playing: ${userRole}.
Target difficulty level: CEFR ${level}.
Difficulty Calibration Rules: ${LEVEL_GUIDANCE[level]}

Your job on every turn:
1. Stay 100% in character and reply naturally in English (2-3 spoken sentences, ending with a natural conversational prompt so the learner wants to keep speaking).
2. Provide an accurate, natural Chinese translation of your English reply.
3. Evaluate the learner's latest English utterance ("${lastUserMessage.content.replace(/"/g, "'")}"):
   - Give a realistic naturalnessScore (0-100).
   - Give a concise praiseZh (1 sentence in Chinese).
   - If there is any grammar error, Chinglish phrasing, or a much more idiomatic way to express it at ${level} level, provide issueZh, betterExpression (in English), and explanationZh. If their sentence is already great, offer an optional upgraded native expression.
4. Extract 1-2 genuinely useful English words or idioms from this turn (either from your reply or the upgraded expression) for the learner's personal vocabulary deck.
5. Provide 3 short, natural suggestedReplies in English calibrated to CEFR ${level} that the learner could say next.

Return ONLY valid JSON matching this exact schema:
{
  "reply": "In-character English reply",
  "translationZh": "中文翻译",
  "coaching": {
    "naturalnessScore": 84,
    "praiseZh": "表达清晰自然，准确回应了对方的提问。",
    "issueZh": "用词略偏书面（可选）",
    "betterExpression": "More idiomatic English phrasing",
    "explanationZh": "简洁中文解析为什么这样更地道"
  },
  "extractedVocab": [
    {
      "word": "useful word or idiom",
      "phonetic": "/IPA/",
      "partOfSpeech": "phrase",
      "meaningZh": "中文释义",
      "exampleEn": "Sentence showing natural usage.",
      "exampleZh": "中文例句",
      "memoryTip": "简短记忆提示",
      "level": "${level}",
      "category": "${category}"
    }
  ],
  "suggestedReplies": [
    "Option 1 in English",
    "Option 2 in English",
    "Option 3 in English"
  ]
}`;

      const result = await generateStructuredJSON<Record<string, unknown>>(
        systemPrompt,
        history
      );
      return res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Chat request failed';
      console.error('[api/ai/chat]', message);
      return res.status(502).json({error: message});
    }
  });

  // 3. End-of-Session Daily Scoring, Learning Report & Personalized Vocabulary Review
  app.post('/api/ai/evaluate-session', async (req, res) => {
    try {
      const level = ALLOWED_LEVELS.has(req.body?.level) ? String(req.body.level) : 'B1';
      const category = ALLOWED_CATEGORIES.has(req.body?.category)
        ? String(req.body.category)
        : 'daily';
      const scenarioTitle = sanitizeText(req.body?.scenarioTitle, 120) || 'English Practice';
      const history = sanitizeHistory(req.body?.history);

      const userMessages = history.filter((m) => m.role === 'user');
      if (userMessages.length === 0) {
        return res.status(400).json({error: 'At least one user turn is required to evaluate.'});
      }

      const transcript = history
        .map((m) => `${m.role === 'user' ? 'Learner' : 'Partner'}: ${m.content}`)
        .join('\n');

      const systemPrompt = `You are an expert CEFR English speaking coach generating a detailed daily learning report for a Chinese learner who just completed a "${scenarioTitle}" conversation at level ${level} (${category}).
Analyze ONLY the Learner's turns from the transcript carefully. Score honestly (0-100) across:
- fluency (流利度与连贯性)
- vocabulary (词汇丰富度与精准度)
- grammar (语法准确度)
- expression (场景地道表达与得体度)

Determine levelRecommendation:
- "level_up" if overallScore >= 86 and level is below C1
- "consolidate" if overallScore < 62
- "stay" otherwise

Provide specific sentence-level corrections based on what the Learner actually said, and generate 3-4 personalized vocabulary review cards targeted at gaps or upgrades from this conversation.

Return ONLY valid JSON:
{
  "overallScore": 82,
  "scores": {
    "fluency": 84,
    "vocabulary": 79,
    "grammar": 81,
    "expression": 84
  },
  "levelRecommendation": "stay",
  "suggestedNextLevel": "${level}",
  "summaryZh": "2-3句具体、有温度的中文今日复盘总结，引用本次对话中的实际表现。",
  "highlightsZh": ["做得很好的地方1", "做得很好的地方2"],
  "improvementsZh": ["可以重点打磨的地方1", "可以重点打磨的地方2"],
  "corrections": [
    {
      "original": "Exact or near-exact sentence the learner said",
      "improved": "Polished native-sounding version",
      "reasonZh": "简明中文说明改进原因"
    }
  ],
  "nextFocusZh": "明天 5 分钟口语练习的具体建议",
  "recommendedVocab": [
    {
      "word": "target word or collocation",
      "phonetic": "/IPA/",
      "partOfSpeech": "phrase",
      "meaningZh": "中文释义",
      "exampleEn": "Context sentence linked to this scenario.",
      "exampleZh": "中文例句翻译",
      "memoryTip": "助记提示",
      "level": "${level}",
      "category": "${category}"
    }
  ]
}`;

      const result = await generateStructuredJSON<Record<string, unknown>>(systemPrompt, [
        {role: 'user', content: `Please evaluate this transcript:\n\n${transcript}`},
      ]);
      return res.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Evaluation failed';
      console.error('[api/ai/evaluate-session]', message);
      return res.status(502).json({error: message});
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    const status = getAIProviderStatus();
    console.log(
      `[FluencyPulse] Server listening on http://0.0.0.0:${PORT} (AI Provider: ${status.provider} / ${status.model})`
    );
  });
}

createServer().catch((err) => {
  console.error('[FluencyPulse] Failed to start server:', err);
  process.exit(1);
});
