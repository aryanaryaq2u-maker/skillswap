import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';

const PORT = 3000;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getSupabaseServerConfig() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
  return {
    url: url.trim(),
    anonKey: anonKey.trim(),
    configured: Boolean(url.trim() && anonKey.trim()),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', async (_req, res) => {
    const sb = getSupabaseServerConfig();
    const geminiConfigured = Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    );
    let schemaReady = false;
    if (sb.configured) {
      try {
        const probe = await fetch(`${sb.url}/rest/v1/profiles?select=id&limit=1`, {
          headers: {
            apikey: sb.anonKey,
            Authorization: `Bearer ${sb.anonKey}`,
          },
        });
        schemaReady = probe.ok;
      } catch {
        schemaReady = false;
      }
    }
    res.json({
      ok: true,
      supabaseConfigured: sb.configured,
      schemaReady,
      geminiConfigured,
    });
  });

  app.get('/api/supabase/sql', (_req, res) => {
    try {
      const sqlPath = path.resolve(process.cwd(), 'supabase', 'schema.sql');
      const sql = fs.readFileSync(sqlPath, 'utf-8');
      res.json({ sql });
    } catch {
      res.status(404).json({ error: 'SQL schema file not found.' });
    }
  });

  app.post('/api/ai/match-explain', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured.' });
      return;
    }

    const { currentUser, candidate } = req.body ?? {};
    if (!currentUser || !candidate) {
      res.status(400).json({ error: 'Both currentUser and candidate profiles are required.' });
      return;
    }

    const prompt = `You are SkillSwap's matching assistant. Compare two user profiles and explain whether a reciprocal skill exchange may be useful.
Do not invent skills, availability, experience or ratings. If reciprocal fit is missing, say so clearly.

Current User: ${JSON.stringify({
      name: currentUser.displayName,
      teaches: currentUser.teachingSkills,
      wants: currentUser.learningSkills,
      availability: currentUser.availability,
      languages: currentUser.languages,
      formats: currentUser.sessionFormats,
    })}

Candidate: ${JSON.stringify({
      name: candidate.displayName,
      teaches: candidate.teachingSkills,
      wants: candidate.learningSkills,
      availability: candidate.availability,
      languages: candidate.languages,
      formats: candidate.sessionFormats,
    })}`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              matchStrength: { type: Type.STRING, description: 'strong, possible, or weak' },
              sharedLearningFit: { type: Type.ARRAY, items: { type: Type.STRING } },
              reciprocalFit: { type: Type.ARRAY, items: { type: Type.STRING } },
              availabilityFit: { type: Type.STRING, description: 'overlap, unknown, or mismatch' },
              reasons: { type: Type.ARRAY, items: { type: Type.STRING } },
              questionsToConfirm: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({ data: parsed });
    } catch (err) {
      res.json({
        fallback: true,
        error: err instanceof Error ? err.message : 'AI match explanation failed.',
      });
    }
  });

  app.post('/api/ai/roadmap', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured.' });
      return;
    }

    const { skill, level, goal, hours } = req.body ?? {};
    if (!skill || !goal) {
      res.status(400).json({ error: 'Skill and target goal are required.' });
      return;
    }

    const prompt = `Create a practical beginner-friendly learning roadmap.
Input: skill=${String(skill)}, current level=${String(level || 'Beginner')}, target outcome=${String(goal)}, time per week=${String(hours || 3)} hours.
Use realistic steps, no paid-resource requirement, and keep the plan aligned to the user's time. Do not claim certification.`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              durationWeeks: { type: Type.INTEGER },
              milestones: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    week: { type: Type.INTEGER },
                    title: { type: Type.STRING },
                    tasks: { type: Type.ARRAY, items: { type: Type.STRING } },
                    successCheck: { type: Type.STRING },
                  },
                },
              },
              firstSessionPlan: { type: Type.ARRAY, items: { type: Type.STRING } },
              disclaimer: { type: Type.STRING },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({ data: parsed });
    } catch (err) {
      res.json({
        fallback: true,
        error: err instanceof Error ? err.message : 'AI roadmap generation failed.',
      });
    }
  });

  app.post('/api/ai/bio', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured.' });
      return;
    }

    const { profileDetails } = req.body ?? {};
    if (!profileDetails) {
      res.status(400).json({ error: 'Profile details are required.' });
      return;
    }

    const prompt = `Rewrite the user's profile details into a friendly 2-3 sentence SkillSwap bio. Use only the supplied information. Do not invent qualifications, years of experience or achievements. Keep the tone welcoming and honest. Input: ${JSON.stringify(profileDetails)}`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'Return plain text only (2-3 concise sentences). Never invent credentials.',
        },
      });

      res.json({ bio: (response.text ?? '').trim() });
    } catch (err) {
      res.json({
        fallback: true,
        error: err instanceof Error ? err.message : 'AI bio generation failed.',
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SkillSwap server listening on http://localhost:${PORT}`);
  });
}

startServer();
