'use strict';

const OpenAI = require('openai');

// Lazy-initialize so missing key doesn't crash on startup
let openai;
const getOpenAI = () => {
  if (!openai) openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  return openai;
};

exports.analyzeComposition = async (req, res) => {
  try {
    if (!process.env.OPENAI_API_KEY) {
      return res.status(503).json({ error: 'AI service not configured (missing API key)' });
    }

    const { composition, medicineName } = req.body;

    const prompt = `You are a pharmaceutical expert. Analyze the following medicine composition and provide a safety assessment.

Medicine Name: ${medicineName}
Composition: ${composition}

Please provide:
1. Whether the composition looks valid and appropriate
2. Key active ingredients identified
3. Any potential drug interactions or concerns
4. Overall safety rating: SAFE / WARNING / UNSAFE
5. Brief recommendation

Respond in JSON format:
{
  "safetyRating": "SAFE|WARNING|UNSAFE",
  "activeIngredients": [],
  "concerns": [],
  "interactions": [],
  "recommendation": "",
  "isValid": true|false,
  "summary": ""
}`;

    const response = await getOpenAI().chat.completions.create({
      model: 'gpt-4',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.2
    });

    const content = response.choices[0].message.content;
    const analysis = JSON.parse(content);

    res.json(analysis);
  } catch (err) {
    res.status(500).json({ error: 'AI analysis failed: ' + err.message });
  }
};
