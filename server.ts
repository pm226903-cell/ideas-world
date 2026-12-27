import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '1mb' }));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.post('/api/ai/assist', async (req, res) => {
  try {
    const { title = '', description = '', category = 'Technology', mode = 'refine', language = 'en', question = '' } = req.body || {};

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
      return;
    }

    const cleanTitle = String(title).slice(0, 200);
    const cleanDesc = String(description).slice(0, 3000);
    const cleanCategory = String(category).slice(0, 50);
    const cleanQuestion = String(question).slice(0, 800);
    const langLabel = language === 'te' ? 'Telugu (తెలుగు)' : 'English';

    if (!cleanTitle.trim() && !cleanDesc.trim() && !cleanQuestion.trim()) {
      res.status(400).json({ error: 'Please provide an idea title, description, or prompt first.' });
      return;
    }

    const systemInstruction = `You are the IDEAS WORLD AI Idea Assistant. Help creators sharpen, structure, and expand practical real-world ideas clearly and concisely. Respond strictly in ${langLabel}. Never invent fake scores or fabricated percentages.`;

    const promptMap: Record<string, string> = {
      refine: `Refine this idea so it reads clearly and compellingly for a global community. Provide JSON with: improvedTitle, improvedDescription (2-3 crisp paragraphs), suggestedCategory (one of: Technology, Sustainability, Education, Health, Design, Community, Science, Business), suggestedTags (array of 3-5 short lowercase words), and nextSteps (array of 3 actionable steps).\n\nTitle: ${cleanTitle}\nCategory: ${cleanCategory}\nDescription: ${cleanDesc}`,
      expand: `Expand this idea into a practical blueprint. Provide JSON with: improvedTitle, improvedDescription (include Problem, Solution, and Who Benefits), suggestedCategory (one of: Technology, Sustainability, Education, Health, Design, Community, Science, Business), suggestedTags (array of 3-5 short lowercase words), and nextSteps (array of 4 concrete build steps).\n\nTitle: ${cleanTitle}\nCategory: ${cleanCategory}\nDescription: ${cleanDesc}`,
      ask: `Answer the creator's question thoughtfully using plain prose.\n\nIdea Context: ${cleanTitle} (${cleanCategory}) — ${cleanDesc}\n\nQuestion: ${cleanQuestion}`,
    };

    const selectedMode = mode in promptMap ? mode : 'refine';

    if (selectedMode === 'ask') {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: promptMap.ask,
        system_instruction: systemInstruction,
        store: false,
      });
      res.json({ answer: interaction.output_text || 'No response generated.' });
      return;
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: promptMap[selectedMode],
      system_instruction: systemInstruction,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            improvedTitle: { type: 'string' },
            improvedDescription: { type: 'string' },
            suggestedCategory: {
              type: 'string',
              enum: ['Technology', 'Sustainability', 'Education', 'Health', 'Design', 'Community', 'Science', 'Business'],
            },
            suggestedTags: {
              type: 'array',
              items: { type: 'string' },
            },
            nextSteps: {
              type: 'array',
              items: { type: 'string' },
            },
          },
          required: ['improvedTitle', 'improvedDescription', 'suggestedCategory', 'suggestedTags', 'nextSteps'],
        },
      },
    });

    const raw = interaction.output_text?.trim() || '{}';
    const parsed = JSON.parse(raw);
    res.json(parsed);
  } catch (err: unknown) {
    console.error('AI Assist error:', err);
    const message = err instanceof Error ? err.message : 'Unable to reach the AI Idea Assistant.';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    } else {
      app.use(express.static(__dirname));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(__dirname, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`IDEAS WORLD server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
