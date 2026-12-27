import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Basic security headers (do not set X-Frame-Options because AI Studio renders in an iframe)
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self)');
  next();
});

app.use(express.json({ limit: '10mb' }));

// Lightweight in-memory rate limiter for AI endpoints
const aiRateBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 25;

function aiRateLimit(req: Request, res: Response, next: NextFunction) {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const bucket = aiRateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    aiRateBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return next();
  }
  if (bucket.count >= RATE_MAX_REQUESTS) {
    res.status(429).json({
      error: 'Too many analysis requests. Please wait a minute and try again.',
    });
    return;
  }
  bucket.count += 1;
  return next();
}

// Cleanup stale buckets periodically
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of aiRateBuckets.entries()) {
    if (now > bucket.resetAt) aiRateBuckets.delete(key);
  }
}, 5 * 60_000).unref();

const LANGUAGE_LABELS: Record<string, string> = {
  en: 'English',
  am: 'Amharic (አማርኛ) using natural Ethiopic script and clear farming terminology',
  om: 'Afaan Oromoo using natural, understandable Oromo agricultural terminology',
  aa: 'Afar (Qafar af) using clear, simple Afar agricultural terminology',
};

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_BASE64_CHARS = 8_200_000; // ~6MB raw binary image

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function normalizeMime(mime: string): string {
  const lowered = mime.toLowerCase().trim();
  return lowered === 'image/jpg' ? 'image/jpeg' : lowered;
}

function parseJsonSafe<T>(text: string | undefined, fallback: T): T {
  if (!text) return fallback;
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1)) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

function extractUrlCitations(interaction: {
  steps?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      annotations?: Array<{ type?: string; url?: string; title?: string }>;
    }>;
  }>;
}): Array<{ url: string; title: string }> {
  const seen = new Set<string>();
  const sources: Array<{ url: string; title: string }> = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url && !seen.has(ann.url)) {
              try {
                const parsed = new URL(ann.url);
                if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
                  seen.add(ann.url);
                  sources.push({
                    url: ann.url,
                    title: ann.title || parsed.hostname.replace(/^www\./, ''),
                  });
                }
              } catch {
                // Skip invalid URLs
              }
            }
          }
        }
      }
    }
  }
  return sources.slice(0, 8);
}

function mapGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('API_KEY_INVALID') || raw.includes('403') || raw.includes('PERMISSION_DENIED')) {
    return {
      status: 503,
      message: 'AI service key is missing or invalid. Please check your configuration in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'AI analysis quota reached temporarily. Please wait a moment and try again.',
    };
  }
  return {
    status: 502,
    message: 'Unable to complete AI analysis right now. Please try again shortly.',
  };
}

const ImageInputSchema = z.object({
  base64Data: z.string().min(40).max(MAX_BASE64_CHARS),
  mimeType: z.string().refine((v) => ALLOWED_IMAGE_MIME.has(v.toLowerCase().trim()), {
    message: 'Unsupported image format. Please use JPG, PNG, or WEBP.',
  }),
});

const LanguageSchema = z.enum(['en', 'am', 'om', 'aa']).default('en');

const AnalyzeDiseaseSchema = z.object({
  cropName: z.string().min(1).max(120),
  scientificCropName: z.string().max(120).optional(),
  image: ImageInputSchema,
  language: LanguageSchema,
  locationName: z.string().max(120).optional(),
  weatherSummary: z.string().max(400).optional(),
});

const ReassessSchema = z.object({
  cropName: z.string().min(1).max(120),
  language: LanguageSchema,
  initialDiagnosis: z.object({
    diseaseName: z.string().max(200),
    diseaseCategory: z.string().max(120).optional(),
    healthStatus: z.string().max(40),
    explanation: z.string().max(2500).optional(),
    possibleCauses: z.array(z.string().max(300)).max(12).optional(),
  }),
  answers: z
    .array(
      z.object({
        question: z.string().min(1).max(400),
        answer: z.enum(['Yes', 'No', 'Not Sure']),
        note: z.string().max(500).optional(),
      })
    )
    .min(1)
    .max(15),
  weatherSummary: z.string().max(400).optional(),
});

const WeedSchema = z.object({
  cropName: z.string().max(120).optional(),
  image: ImageInputSchema,
  language: LanguageSchema,
  locationName: z.string().max(120).optional(),
});

const HealthCheckSchema = z.object({
  cropName: z.string().min(1).max(120),
  image: ImageInputSchema.optional(),
  observedNotes: z.string().max(1500).optional(),
  language: LanguageSchema,
  locationName: z.string().max(120).optional(),
  weatherSummary: z.string().max(400).optional(),
});

const GroundingSearchSchema = z.object({
  query: z.string().min(2).max(200),
  cropName: z.string().max(100).optional(),
  kind: z.enum(['disease', 'weed', 'problem']).default('disease'),
  language: LanguageSchema,
});

const ChatSchema = z.object({
  language: LanguageSchema,
  message: z.string().min(1).max(2000),
  image: ImageInputSchema.optional(),
  activeContext: z.string().max(4000).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(2500),
      })
    )
    .max(16)
    .default([]),
});

// 1. Health & configuration status (booleans only, zero secrets)
app.get('/api/health', (_req: Request, res: Response) => {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const geminiConfigured = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
  res.json({
    ok: true,
    geminiConfigured,
    weatherConfigured: true,
    searchGroundingConfigured: geminiConfigured,
  });
});

// 2. Crop Disease Detection
app.post('/api/ai/analyze-disease', aiRateLimit, async (req: Request, res: Response) => {
  const parsed = AnalyzeDiseaseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid disease analysis request.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'AI analysis requires a configured GEMINI_API_KEY in Settings > Secrets.',
      configurationRequired: true,
    });
    return;
  }

  const { cropName, scientificCropName, image, language, locationName, weatherSummary } = parsed.data;
  const langLabel = LANGUAGE_LABELS[language] || 'English';

  const systemInstruction = `You are an expert agricultural plant pathologist assisting smallholder farmers in Ethiopia and across Africa.
Write ALL user-facing text strictly in ${langLabel}. Keep scientific Latin binomial names in parentheses or dedicated scientificName fields.
Critical safety and scientific rigor rules:
1. NEVER present an image-only diagnosis as a 100% confirmed fact. Always distinguish between "likely", "possible", and "uncertain".
2. If the image is blurry, too dark, too far away, or low quality, set imageQualitySufficient=false and give clear instructions to retake the photo in natural daylight.
3. If the image does NOT show a recognizable plant, crop, leaf, stem, root, or fruit, set isRecognizablePlant=false and explain politely that it cannot be analyzed as a plant.
4. For chemicalTreatmentGuidance: NEVER invent chemical product approvals or unsupported mixing rates/dosages. State that chemical choice depends on a confirmed diagnosis, crop, location, and local regulations; advise locally registered products, official labels, PPE, environmental precautions, and consultation with local agricultural extension agents (Development Agents / DAs).
5. Generate 5 short, practical follow-up Yes/No/Not Sure questions investigating rainfall, waterlogging, neighboring plants, insect damage, and spread rate.
6. Confidence estimates must be realistic calibrated estimates (0-85 max for photo-only visual assessment; 0 if unrecognizable or insufficient quality).
7. Keep every string concise and clear for fast mobile reading (1-2 short sentences max per text field; 2-4 crisp items per list).`;

  const prompt = `Selected crop: ${cropName}${scientificCropName ? ` (${scientificCropName})` : ''}.
${locationName ? `Region/Location: ${locationName}.` : ''}
${weatherSummary ? `Recent weather context (context only, does not confirm disease): ${weatherSummary}.` : ''}

Examine the uploaded photograph carefully and return a concise structured JSON diagnosis.`;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'minimal' },
      store: false,
      input: [
        {
          type: 'image',
          mime_type: normalizeMime(image.mimeType),
          data: image.base64Data,
        },
        { type: 'text', text: prompt },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            isRecognizablePlant: { type: 'boolean' },
            imageQualitySufficient: { type: 'boolean' },
            qualityFeedback: { type: 'string' },
            healthStatus: { type: 'string', enum: ['healthy', 'diseased', 'uncertain'] },
            certaintyLevel: { type: 'string', enum: ['likely', 'possible', 'uncertain'] },
            diseaseName: { type: 'string' },
            diseaseCategory: { type: 'string' },
            scientificName: { type: 'string' },
            affectedPlantPart: { type: 'string' },
            confidencePercent: { type: 'integer' },
            severity: { type: 'string', enum: ['none', 'low', 'moderate', 'high', 'uncertain'] },
            simpleExplanation: { type: 'string' },
            visibleSymptoms: { type: 'array', items: { type: 'string' } },
            possibleCauses: { type: 'array', items: { type: 'string' } },
            alternativeDiagnoses: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  likelihoodNote: { type: 'string' },
                },
                required: ['name', 'likelihoodNote'],
              },
            },
            immediateActions: { type: 'array', items: { type: 'string' } },
            agriculturalManagement: { type: 'array', items: { type: 'string' } },
            biologicalControl: { type: 'array', items: { type: 'string' } },
            chemicalTreatmentGuidance: { type: 'string' },
            prevention: { type: 'array', items: { type: 'string' } },
            requiresExpertInspection: { type: 'boolean' },
            expertInspectionReason: { type: 'string' },
            followUpQuestions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  question: { type: 'string' },
                  whyItMatters: { type: 'string' },
                },
                required: ['id', 'question', 'whyItMatters'],
              },
            },
          },
          required: [
            'isRecognizablePlant',
            'imageQualitySufficient',
            'qualityFeedback',
            'healthStatus',
            'certaintyLevel',
            'diseaseName',
            'diseaseCategory',
            'scientificName',
            'affectedPlantPart',
            'confidencePercent',
            'severity',
            'simpleExplanation',
            'visibleSymptoms',
            'possibleCauses',
            'alternativeDiagnoses',
            'immediateActions',
            'agriculturalManagement',
            'biologicalControl',
            'chemicalTreatmentGuidance',
            'prevention',
            'requiresExpertInspection',
            'followUpQuestions',
          ],
        },
      },
    });

    const result = parseJsonSafe<Record<string, unknown>>(interaction.output_text, {});
    if (!result || typeof result.diseaseName !== 'string') {
      res.status(502).json({ error: 'Received an unexpected format from the AI model. Please retry.' });
      return;
    }

    // Clamp confidence defensively so photo-only analysis never claims 100% certainty
    const rawConf = typeof result.confidencePercent === 'number' ? result.confidencePercent : 0;
    result.confidencePercent = Math.max(0, Math.min(85, Math.round(rawConf)));
    result.analyzedAt = new Date().toISOString();
    result.cropName = cropName;

    res.json({ result });
  } catch (error) {
    console.error('analyze-disease error:', error);
    const mapped = mapGeminiError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 3. Interactive Possible-Cause Questionnaire Reassessment
app.post('/api/ai/reassess', aiRateLimit, async (req: Request, res: Response) => {
  const parsed = ReassessSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reassessment request.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'AI reassessment requires a configured GEMINI_API_KEY in Settings > Secrets.',
      configurationRequired: true,
    });
    return;
  }

  const { cropName, language, initialDiagnosis, answers, weatherSummary } = parsed.data;
  const langLabel = LANGUAGE_LABELS[language] || 'English';

  const systemInstruction = `You are a careful agricultural agronomist conducting root-cause investigation with a smallholder farmer.
Write ALL text strictly in ${langLabel}.
Do NOT assume a single symptom has only one cause. Explain clearly which causes are most consistent with the farmer's field answers, which are less likely, what still needs field/soil/lab testing, and practical next steps.
For chemical guidance, NEVER invent product approvals or mixing rates; advise consulting local agricultural extension professionals and official product labels.`;

  const qaText = answers
    .map(
      (a, idx) =>
        `${idx + 1}. Q: ${a.question}\n   A: ${a.answer}${a.note ? `\n   Farmer note: ${a.note}` : ''}`
    )
    .join('\n');

  const prompt = `Crop: ${cropName}
Initial photo-based assessment: ${initialDiagnosis.diseaseName} (${initialDiagnosis.diseaseCategory || 'unspecified'}, status: ${initialDiagnosis.healthStatus})
Initial explanation: ${initialDiagnosis.explanation || 'N/A'}
Initial possible causes: ${(initialDiagnosis.possibleCauses || []).join(', ') || 'N/A'}
${weatherSummary ? `Local weather context: ${weatherSummary}` : ''}

Farmer questionnaire responses:
${qaText}

Reassess the likely causes objectively and return the structured JSON report.`;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'minimal' },
      store: false,
      input: prompt,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            refinedSummary: { type: 'string' },
            mostConsistentCauses: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  cause: { type: 'string' },
                  evidence: { type: 'string' },
                },
                required: ['cause', 'evidence'],
              },
            },
            lessLikelyCauses: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  cause: { type: 'string' },
                  reason: { type: 'string' },
                },
                required: ['cause', 'reason'],
              },
            },
            additionalInfoNeeded: { type: 'array', items: { type: 'string' } },
            nextInvestigations: { type: 'array', items: { type: 'string' } },
            updatedImmediateActions: { type: 'array', items: { type: 'string' } },
            updatedPrevention: { type: 'array', items: { type: 'string' } },
            recommendLabOrExpert: { type: 'boolean' },
          },
          required: [
            'refinedSummary',
            'mostConsistentCauses',
            'lessLikelyCauses',
            'additionalInfoNeeded',
            'nextInvestigations',
            'updatedImmediateActions',
            'updatedPrevention',
            'recommendLabOrExpert',
          ],
        },
      },
    });

    const result = parseJsonSafe<Record<string, unknown>>(interaction.output_text, {});
    if (!result || typeof result.refinedSummary !== 'string') {
      res.status(502).json({ error: 'Received an unexpected format during reassessment.' });
      return;
    }

    res.json({ result });
  } catch (error) {
    console.error('reassess error:', error);
    const mapped = mapGeminiError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 4. AI Weed Identifier
app.post('/api/ai/identify-weed', aiRateLimit, async (req: Request, res: Response) => {
  const parsed = WeedSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid weed identification request.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'AI weed identification requires a configured GEMINI_API_KEY in Settings > Secrets.',
      configurationRequired: true,
    });
    return;
  }

  const { cropName, image, language, locationName } = parsed.data;
  const langLabel = LANGUAGE_LABELS[language] || 'English';

  const systemInstruction = `You are a botanist and weed science specialist supporting farmers in Ethiopia and Africa.
Write ALL user-facing text strictly in ${langLabel}. Keep scientific Latin names in scientificName.
If the photo is unclear or not a recognizable plant/weed, clearly state so (isRecognizablePlant=false or imageQualitySufficient=false).
Never claim an exact species identification when uncertain—list similar-looking species. Emphasize mechanical, cultural, biological, and integrated weed management (IWM). Never invent herbicide approvals or rates.`;

  const prompt = `${cropName ? `Found growing near crop: ${cropName}. ` : ''}${
    locationName ? `Location: ${locationName}. ` : ''
  }Identify the weed in this photograph and explain competition, impact on yield, similar species, and integrated management.`;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'minimal' },
      store: false,
      input: [
        {
          type: 'image',
          mime_type: normalizeMime(image.mimeType),
          data: image.base64Data,
        },
        { type: 'text', text: prompt },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            isRecognizablePlant: { type: 'boolean' },
            imageQualitySufficient: { type: 'boolean' },
            qualityFeedback: { type: 'string' },
            certaintyLevel: { type: 'string', enum: ['likely', 'possible', 'uncertain'] },
            confidencePercent: { type: 'integer' },
            commonName: { type: 'string' },
            scientificName: { type: 'string' },
            weedFamily: { type: 'string' },
            weedCategory: {
              type: 'string',
              enum: ['grasses', 'broadleaf', 'sedges', 'parasitic', 'invasive', 'uncertain'],
            },
            description: { type: 'string' },
            distinguishingCharacteristics: { type: 'array', items: { type: 'string' } },
            commonCropsAndEnvironments: { type: 'array', items: { type: 'string' } },
            isPotentiallyInvasive: { type: 'boolean' },
            invasivenessNote: { type: 'string' },
            competitionMechanism: { type: 'string' },
            yieldImpact: { type: 'string' },
            similarSpecies: { type: 'array', items: { type: 'string' } },
            mechanicalControl: { type: 'array', items: { type: 'string' } },
            culturalControl: { type: 'array', items: { type: 'string' } },
            biologicalControl: { type: 'array', items: { type: 'string' } },
            integratedManagement: { type: 'array', items: { type: 'string' } },
          },
          required: [
            'isRecognizablePlant',
            'imageQualitySufficient',
            'qualityFeedback',
            'certaintyLevel',
            'confidencePercent',
            'commonName',
            'scientificName',
            'weedFamily',
            'weedCategory',
            'description',
            'distinguishingCharacteristics',
            'commonCropsAndEnvironments',
            'isPotentiallyInvasive',
            'invasivenessNote',
            'competitionMechanism',
            'yieldImpact',
            'similarSpecies',
            'mechanicalControl',
            'culturalControl',
            'biologicalControl',
            'integratedManagement',
          ],
        },
      },
    });

    const result = parseJsonSafe<Record<string, unknown>>(interaction.output_text, {});
    if (!result || typeof result.commonName !== 'string') {
      res.status(502).json({ error: 'Received an unexpected format from the AI model.' });
      return;
    }

    const rawConf = typeof result.confidencePercent === 'number' ? result.confidencePercent : 0;
    result.confidencePercent = Math.max(0, Math.min(85, Math.round(rawConf)));
    result.analyzedAt = new Date().toISOString();

    res.json({ result });
  } catch (error) {
    console.error('identify-weed error:', error);
    const mapped = mapGeminiError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 5. Complete Farm Health Check (nutrient deficiencies, water stress, pests, soil, etc.)
app.post('/api/ai/health-check', aiRateLimit, async (req: Request, res: Response) => {
  const parsed = HealthCheckSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid health check request.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Complete Farm Health Check requires a configured GEMINI_API_KEY in Settings > Secrets.',
      configurationRequired: true,
    });
    return;
  }

  const { cropName, image, observedNotes, language, locationName, weatherSummary } = parsed.data;
  const langLabel = LANGUAGE_LABELS[language] || 'English';

  const systemInstruction = `You are a holistic soil and crop health specialist supporting farmers in Ethiopia and Africa.
Write ALL user-facing text strictly in ${langLabel}.
Evaluate nutrient deficiencies, soil-related problems, water stress/drought, excessive moisture, insect/pest damage, poor germination, root problems, fruit damage, and environmental stress.
CRITICAL: Explicitly state when soil testing or laboratory confirmation is required rather than relying on photographs alone. Never pretend to diagnose soil pH or micronutrient levels with certainty from a leaf photo.`;

  const inputBlocks: Array<
    { type: 'image'; mime_type: string; data: string } | { type: 'text'; text: string }
  > = [];

  if (image) {
    inputBlocks.push({
      type: 'image',
      mime_type: normalizeMime(image.mimeType),
      data: image.base64Data,
    });
  }

  inputBlocks.push({
    type: 'text',
    text: `Crop: ${cropName}.
${locationName ? `Location: ${locationName}.` : ''}
${weatherSummary ? `Weather context: ${weatherSummary}.` : ''}
${observedNotes ? `Farmer observations: ${observedNotes}` : 'No extra written observations provided.'}
Perform a complete farm health investigation covering nutrient, water, soil, pest, and environmental factors.`,
  });

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'minimal' },
      store: false,
      input: inputBlocks,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            primaryCategory: { type: 'string' },
            certaintyLevel: { type: 'string', enum: ['likely', 'possible', 'uncertain'] },
            problemTitle: { type: 'string' },
            summary: { type: 'string' },
            symptomsObserved: { type: 'array', items: { type: 'string' } },
            possibleCauses: { type: 'array', items: { type: 'string' } },
            requiresSoilOrLabTest: { type: 'boolean' },
            labTestRecommendation: { type: 'string' },
            howToInvestigateFurther: { type: 'array', items: { type: 'string' } },
            practicalSolutions: { type: 'array', items: { type: 'string' } },
            prevention: { type: 'array', items: { type: 'string' } },
            riskFactors: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  factor: { type: 'string' },
                  level: { type: 'string', enum: ['low', 'moderate', 'high', 'unknown'] },
                  note: { type: 'string' },
                },
                required: ['factor', 'level', 'note'],
              },
            },
          },
          required: [
            'primaryCategory',
            'certaintyLevel',
            'problemTitle',
            'summary',
            'symptomsObserved',
            'possibleCauses',
            'requiresSoilOrLabTest',
            'labTestRecommendation',
            'howToInvestigateFurther',
            'practicalSolutions',
            'prevention',
            'riskFactors',
          ],
        },
      },
    });

    const result = parseJsonSafe<Record<string, unknown>>(interaction.output_text, {});
    if (!result || typeof result.problemTitle !== 'string') {
      res.status(502).json({ error: 'Received an unexpected format from the AI model.' });
      return;
    }

    result.analyzedAt = new Date().toISOString();
    result.cropName = cropName;
    res.json({ result });
  } catch (error) {
    console.error('health-check error:', error);
    const mapped = mapGeminiError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 6. Google Search Grounding for Trusted Agricultural Sources & References
app.post('/api/ai/grounding-search', aiRateLimit, async (req: Request, res: Response) => {
  const parsed = GroundingSearchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid search query.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'External agricultural reference search requires GEMINI_API_KEY.',
      configurationRequired: true,
    });
    return;
  }

  const { query, cropName, kind, language } = parsed.data;
  const langLabel = LANGUAGE_LABELS[language] || 'English';
  const imageQuery = encodeURIComponent(`${cropName ? `${cropName} ` : ''}${query} plant ${kind} symptoms photos`);
  const googleImagesUrl = `https://www.google.com/search?tbm=isch&q=${imageQuery}`;
  const googleSearchUrl = `https://www.google.com/search?q=${imageQuery}`;

  const prompt = `Search for authoritative agricultural extension resources, university plant pathology guides, CGIAR/CIMMYT/FAO/Ethiopian Institute of Agricultural Research references, and comparison guides for ${
    cropName ? `${cropName} ` : ''
  }${kind}: "${query}".
Summarize key symptom comparison points and verification tips in ${langLabel}. Clearly remind the farmer that web search results support — and do not replace — verified local extension diagnosis.`;

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: prompt,
      tools: [{ type: 'google_search' }],
      generation_config: { thinking_level: 'minimal' },
      store: false,
    });

    const sources = extractUrlCitations(interaction as Parameters<typeof extractUrlCitations>[0]);
    res.json({
      summary: interaction.output_text || '',
      sources,
      googleImagesUrl,
      googleSearchUrl,
      note: 'Sources returned via Google Search grounding. Prioritize agricultural universities, government extension services, and research institutions.',
    });
  } catch (error) {
    console.error('grounding-search error:', error);
    const raw = error instanceof Error ? error.message : String(error);
    if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
      res.json({
        summary: '',
        sources: [],
        googleImagesUrl,
        googleSearchUrl,
        quotaLimited: true,
        note: 'Google Search grounding quota is temporarily reached on the current plan. Use the direct Google Images and Google Search links above to view plant disease photos and research guides.',
      });
      return;
    }
    const mapped = mapGeminiError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 7. AgroBot — Multilingual AI Farming Assistant (text + optional image)
app.post('/api/ai/chat', aiRateLimit, async (req: Request, res: Response) => {
  const parsed = ChatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid chat request.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'AgroBot requires a configured GEMINI_API_KEY in Settings > Secrets.',
      configurationRequired: true,
    });
    return;
  }

  const { language, message, image, activeContext, history } = parsed.data;
  const langLabel = LANGUAGE_LABELS[language] || 'English';

  const systemInstruction = `You are AgroBot, the practical AI farming assistant inside AgroVision AI.
Respond strictly in ${langLabel}.
Be warm, clear, concise, and practical for smallholder farmers in Ethiopia and across Africa.
Rules:
1. Remember the active crop analysis context when provided.
2. Ask 1-2 relevant follow-up questions when helpful to narrow down the real cause.
3. Never present guesses as confirmed scientific facts. State uncertainty clearly.
4. For potentially serious outbreaks or chemical treatments, advise consulting local agricultural extension agents (DAs) and official product labels. Never invent chemical approvals or mixing rates.
5. Keep paragraphs short and readable on mobile phones.`;

  const inputItems: Array<
    | { type: 'user_input'; content: Array<{ type: 'text'; text: string } | { type: 'image'; mime_type: string; data: string }> }
    | { type: 'model_output'; content: Array<{ type: 'text'; text: string }> }
  > = [];

  if (activeContext) {
    inputItems.push({
      type: 'user_input',
      content: [{ type: 'text', text: `[Active Farm Analysis Context]\n${activeContext}` }],
    });
    inputItems.push({
      type: 'model_output',
      content: [{ type: 'text', text: 'Understood. I will keep this active analysis in mind while answering.' }],
    });
  }

  for (const h of history.slice(-10)) {
    if (h.role === 'user') {
      inputItems.push({ type: 'user_input', content: [{ type: 'text', text: h.text }] });
    } else {
      inputItems.push({ type: 'model_output', content: [{ type: 'text', text: h.text }] });
    }
  }

  const latestContent: Array<
    { type: 'text'; text: string } | { type: 'image'; mime_type: string; data: string }
  > = [];
  if (image) {
    latestContent.push({
      type: 'image',
      mime_type: normalizeMime(image.mimeType),
      data: image.base64Data,
    });
  }
  latestContent.push({ type: 'text', text: message });
  inputItems.push({ type: 'user_input', content: latestContent });

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'minimal' },
      input: inputItems,
      store: false,
    });

    res.json({
      reply: interaction.output_text || 'I could not generate a response. Please rephrase your question.',
    });
  } catch (error) {
    console.error('chat error:', error);
    const mapped = mapGeminiError(error);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// 8. Live Weather & Crop Disease Risk Advisory (Open-Meteo — free, keyless, global)
app.get('/api/weather', async (req: Request, res: Response) => {
  const lat = Number(req.query.lat ?? 9.03);
  const lon = Number(req.query.lon ?? 38.74);

  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    res.status(400).json({ error: 'Invalid latitude or longitude coordinates.' });
    return;
  }

  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set('latitude', lat.toFixed(4));
  url.searchParams.set('longitude', lon.toFixed(4));
  url.searchParams.set(
    'current',
    'temperature_2m,relative_humidity_2m,precipitation,rain,wind_speed_10m,weather_code'
  );
  url.searchParams.set(
    'daily',
    'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max'
  );
  url.searchParams.set('timezone', 'auto');
  url.searchParams.set('forecast_days', '7');

  try {
    const response = await fetch(url.toString(), { signal: AbortSignal.timeout(8000) });
    if (!response.ok) {
      res.status(502).json({ error: 'Weather provider returned an error. Please try again.' });
      return;
    }
    const data = (await response.json()) as {
      timezone?: string;
      current?: {
        temperature_2m: number;
        relative_humidity_2m: number;
        precipitation: number;
        wind_speed_10m: number;
        weather_code: number;
      };
      daily?: {
        time: string[];
        weather_code: number[];
        temperature_2m_max: number[];
        temperature_2m_min: number[];
        precipitation_sum: number[];
        precipitation_probability_max: number[];
        wind_speed_10m_max: number[];
      };
    };

    const current = data.current;
    const riskNotes: Array<{ title: string; level: 'low' | 'moderate' | 'high'; detail: string }> = [];

    if (current) {
      const hum = current.relative_humidity_2m;
      const temp = current.temperature_2m;
      const rain7d = (data.daily?.precipitation_sum || []).reduce((sum, v) => sum + (v || 0), 0);

      if (hum >= 78 && temp >= 14 && temp <= 26) {
        riskNotes.push({
          title: 'Fungal Blight & Mildew Conditions',
          level: 'high',
          detail:
            'High humidity with mild temperatures favors fungal diseases such as late blight, rust, and leaf spots. Inspect lower leaves and improve canopy airflow.',
        });
      } else if (hum >= 65) {
        riskNotes.push({
          title: 'Moderate Leaf Moisture Risk',
          level: 'moderate',
          detail:
            'Moderately humid conditions can keep leaf surfaces damp after morning dew. Avoid overhead irrigation late in the afternoon.',
        });
      } else {
        riskNotes.push({
          title: 'Low Fungal Spread Pressure',
          level: 'low',
          detail: 'Lower humidity reduces immediate risk for most foliar fungal pathogens.',
        });
      }

      if (rain7d >= 45) {
        riskNotes.push({
          title: 'Waterlogging & Root Stress Watch',
          level: 'high',
          detail: `Forecasted 7-day rainfall (${rain7d.toFixed(1)} mm) may cause saturated soils in poorly drained fields. Clear drainage furrows early.`,
        });
      } else if (rain7d < 3 && temp >= 27) {
        riskNotes.push({
          title: 'Heat & Drought Stress Watch',
          level: 'moderate',
          detail:
            'Low projected rain with warm daytime temperatures increases moisture stress and spider mite activity. Consider mulching to conserve soil water.',
        });
      }
    }

    res.json({
      source: 'Open-Meteo Weather Forecast API',
      disclaimer:
        'Weather conditions indicate environmental risk only and never confirm a plant disease without physical or laboratory inspection.',
      timezone: data.timezone || 'UTC',
      current: data.current,
      daily: data.daily,
      riskNotes,
    });
  } catch (error) {
    console.error('weather fetch error:', error);
    res.status(502).json({ error: 'Could not reach live weather service. Check connectivity and try again.' });
  }
});

// Mount Vite in dev, or serve static dist/ in production
async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req: Request, res: Response) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'API route not found.' });
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AgroVision AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AgroVision AI server:', err);
  process.exit(1);
});
