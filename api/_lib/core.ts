import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

export interface HandlerResult {
  status: number;
  body: Record<string, unknown>;
}

export interface ApiRequestLike {
  method?: string;
  url?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
  query?: Record<string, unknown>;
  ip?: string;
  on?: (event: string, listener: (...args: unknown[]) => void) => unknown;
}

export interface ApiResponseLike {
  statusCode: number;
  setHeader: (name: string, value: string | string[]) => unknown;
  end: (chunk?: string) => unknown;
}

const LANGUAGE_LABELS: Record<string, string> = {
  en: 'English',
  am: 'Amharic (አማርኛ) using natural Ethiopic script and clear farming terminology',
  om: 'Afaan Oromoo using natural, understandable Oromo agricultural terminology',
  aa: 'Afar (Qafar af) using clear, simple Afar agricultural terminology',
};

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_BASE64_CHARS = 4_200_000; // Stays safely under Vercel's 4.5 MB serverless body limit

// Lightweight per-instance rate limiter
const aiRateBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 25;

function getClientKey(req: ApiRequestLike): string {
  const xff = req.headers?.['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  if (Array.isArray(xff) && xff[0]) {
    return xff[0].split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

export function checkRateLimit(req: ApiRequestLike): HandlerResult | null {
  const key = getClientKey(req);
  const now = Date.now();
  const bucket = aiRateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    aiRateBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return null;
  }
  if (bucket.count >= RATE_MAX_REQUESTS) {
    return {
      status: 429,
      body: { error: 'Too many analysis requests. Please wait a minute and try again.' },
    };
  }
  bucket.count += 1;
  return null;
}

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

function missingKeyResponse(featureName: string): HandlerResult {
  return {
    status: 503,
    body: {
      error: `${featureName} requires GEMINI_API_KEY to be configured in your deployment environment variables (Vercel Project Settings → Environment Variables, or AI Studio Settings → Secrets).`,
      configurationRequired: true,
    },
  };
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

function mapGeminiError(error: unknown): HandlerResult {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('API_KEY_INVALID') || raw.includes('403') || raw.includes('PERMISSION_DENIED')) {
    return {
      status: 503,
      body: {
        error: 'GEMINI_API_KEY is missing or invalid. Please check your Vercel Environment Variables or AI Studio Secrets.',
        configurationRequired: true,
      },
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      body: {
        error: 'AI analysis quota reached temporarily. Please wait a moment and try again.',
      },
    };
  }
  return {
    status: 502,
    body: {
      error: 'Unable to complete AI analysis right now. Please try again shortly.',
    },
  };
}

// Validation schemas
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

// 1. Health check
export async function handleHealth(): Promise<HandlerResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const geminiConfigured = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
  return {
    status: 200,
    body: {
      ok: true,
      geminiConfigured,
      weatherConfigured: true,
      searchGroundingConfigured: geminiConfigured,
    },
  };
}

// 2. Crop Disease Detection
export async function handleAnalyzeDisease(body: unknown): Promise<HandlerResult> {
  const parsed = AnalyzeDiseaseSchema.safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: { error: parsed.error.issues[0]?.message || 'Invalid disease analysis request.' },
    };
  }

  const ai = getGeminiClient();
  if (!ai) {
    return missingKeyResponse('AI crop disease analysis');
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
      return {
        status: 502,
        body: { error: 'Received an unexpected format from the AI model. Please retry.' },
      };
    }

    const rawConf = typeof result.confidencePercent === 'number' ? result.confidencePercent : 0;
    result.confidencePercent = Math.max(0, Math.min(85, Math.round(rawConf)));
    result.analyzedAt = new Date().toISOString();
    result.cropName = cropName;

    return { status: 200, body: { result } };
  } catch (error) {
    console.error('analyze-disease error:', error);
    return mapGeminiError(error);
  }
}

// 3. Interactive Possible-Cause Questionnaire Reassessment
export async function handleReassess(body: unknown): Promise<HandlerResult> {
  const parsed = ReassessSchema.safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: { error: parsed.error.issues[0]?.message || 'Invalid reassessment request.' },
    };
  }

  const ai = getGeminiClient();
  if (!ai) {
    return missingKeyResponse('AI reassessment');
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
      return {
        status: 502,
        body: { error: 'Received an unexpected format during reassessment.' },
      };
    }

    return { status: 200, body: { result } };
  } catch (error) {
    console.error('reassess error:', error);
    return mapGeminiError(error);
  }
}

// 4. AI Weed Identifier
export async function handleIdentifyWeed(body: unknown): Promise<HandlerResult> {
  const parsed = WeedSchema.safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: { error: parsed.error.issues[0]?.message || 'Invalid weed identification request.' },
    };
  }

  const ai = getGeminiClient();
  if (!ai) {
    return missingKeyResponse('AI weed identification');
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
      return {
        status: 502,
        body: { error: 'Received an unexpected format from the AI model.' },
      };
    }

    const rawConf = typeof result.confidencePercent === 'number' ? result.confidencePercent : 0;
    result.confidencePercent = Math.max(0, Math.min(85, Math.round(rawConf)));
    result.analyzedAt = new Date().toISOString();

    return { status: 200, body: { result } };
  } catch (error) {
    console.error('identify-weed error:', error);
    return mapGeminiError(error);
  }
}

// 5. Complete Farm Health Check (other agricultural problems)
export async function handleHealthCheck(body: unknown): Promise<HandlerResult> {
  const parsed = HealthCheckSchema.safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: { error: parsed.error.issues[0]?.message || 'Invalid health check request.' },
    };
  }

  const ai = getGeminiClient();
  if (!ai) {
    return missingKeyResponse('Complete Farm Health Check');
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
      return {
        status: 502,
        body: { error: 'Received an unexpected format from the AI model.' },
      };
    }

    result.analyzedAt = new Date().toISOString();
    result.cropName = cropName;
    return { status: 200, body: { result } };
  } catch (error) {
    console.error('health-check error:', error);
    return mapGeminiError(error);
  }
}

// 6. Google Search Grounding for Trusted Agricultural Sources & References
export async function handleGroundingSearch(body: unknown): Promise<HandlerResult> {
  const parsed = GroundingSearchSchema.safeParse(body);
  if (!parsed.success) {
    return { status: 400, body: { error: 'Invalid search query.' } };
  }

  const { query, cropName, kind, language } = parsed.data;
  const langLabel = LANGUAGE_LABELS[language] || 'English';
  const imageQuery = encodeURIComponent(
    `${cropName ? `${cropName} ` : ''}${query} plant ${kind} symptoms photos`
  );
  const googleImagesUrl = `https://www.google.com/search?tbm=isch&q=${imageQuery}`;
  const googleSearchUrl = `https://www.google.com/search?q=${imageQuery}`;

  const ai = getGeminiClient();
  if (!ai) {
    return missingKeyResponse('External agricultural reference search');
  }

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
    return {
      status: 200,
      body: {
        summary: interaction.output_text || '',
        sources,
        googleImagesUrl,
        googleSearchUrl,
        note: 'Sources returned via Google Search grounding. Prioritize agricultural universities, government extension services, and research institutions.',
      },
    };
  } catch (error) {
    console.error('grounding-search error:', error);
    const raw = error instanceof Error ? error.message : String(error);
    if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
      return {
        status: 200,
        body: {
          summary: '',
          sources: [],
          googleImagesUrl,
          googleSearchUrl,
          quotaLimited: true,
          note: 'Google Search grounding quota is temporarily reached on the current plan. Use the direct Google Images and Google Search links above to view plant disease photos and research guides.',
        },
      };
    }
    return mapGeminiError(error);
  }
}

// 7. AgroBot — Multilingual AI Farming Assistant
export async function handleChat(body: unknown): Promise<HandlerResult> {
  const parsed = ChatSchema.safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: { error: parsed.error.issues[0]?.message || 'Invalid chat request.' },
    };
  }

  const ai = getGeminiClient();
  if (!ai) {
    return missingKeyResponse('AgroBot');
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

    return {
      status: 200,
      body: {
        reply: interaction.output_text || 'I could not generate a response. Please rephrase your question.',
      },
    };
  } catch (error) {
    console.error('chat error:', error);
    return mapGeminiError(error);
  }
}

// 8. Live Weather & Crop Disease Risk Advisory (Open-Meteo — free, keyless)
export async function handleWeather(latParam: unknown, lonParam: unknown): Promise<HandlerResult> {
  const lat = Number(latParam ?? 9.03);
  const lon = Number(lonParam ?? 38.74);

  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return {
      status: 400,
      body: { error: 'Invalid latitude or longitude coordinates.' },
    };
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
      return {
        status: 502,
        body: { error: 'Weather provider returned an error. Please try again.' },
      };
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

    return {
      status: 200,
      body: {
        source: 'Open-Meteo Weather Forecast API',
        disclaimer:
          'Weather conditions indicate environmental risk only and never confirm a plant disease without physical or laboratory inspection.',
        timezone: data.timezone || 'UTC',
        current: data.current,
        daily: data.daily,
        riskNotes,
      },
    };
  } catch (error) {
    console.error('weather fetch error:', error);
    return {
      status: 502,
      body: { error: 'Could not reach live weather service. Check connectivity and try again.' },
    };
  }
}

// Vercel Node.js serverless adapter — guarantees JSON response on every code path
function sendJson(res: ApiResponseLike, status: number, body: Record<string, unknown>) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

async function readJsonBody(req: ApiRequestLike): Promise<{ ok: true; data: unknown } | { ok: false; error: string }> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      try {
        return { ok: true, data: req.body.trim() ? JSON.parse(req.body) : {} };
      } catch {
        return { ok: false, error: 'Malformed JSON request body.' };
      }
    }
    if (typeof Buffer !== 'undefined' && Buffer.isBuffer(req.body)) {
      const text = req.body.toString('utf8');
      try {
        return { ok: true, data: text.trim() ? JSON.parse(text) : {} };
      } catch {
        return { ok: false, error: 'Malformed JSON request body.' };
      }
    }
    return { ok: true, data: req.body };
  }

  if (typeof req.on !== 'function') {
    return { ok: true, data: {} };
  }

  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    const MAX_BYTES = 4.6 * 1024 * 1024;
    let settled = false;

    const done = (res: { ok: true; data: unknown } | { ok: false; error: string }) => {
      if (!settled) {
        settled = true;
        resolve(res);
      }
    };

    req.on!('data', (chunk: unknown) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
      totalBytes += buf.length;
      if (totalBytes > MAX_BYTES) {
        done({ ok: false, error: 'Request payload is too large (max 4.5 MB). Please use a smaller image.' });
        return;
      }
      chunks.push(buf);
    });
    req.on!('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        done({ ok: true, data: {} });
        return;
      }
      try {
        done({ ok: true, data: JSON.parse(raw) });
      } catch {
        done({ ok: false, error: 'Malformed JSON request body.' });
      }
    });
    req.on!('error', () => {
      done({ ok: false, error: 'Failed to read request body.' });
    });
  });
}

export function createVercelJsonHandler(
  allowedMethod: 'GET' | 'POST',
  fn: (req: ApiRequestLike, body: unknown) => Promise<HandlerResult>,
  options?: { rateLimit?: boolean }
) {
  return async (req: ApiRequestLike, res: ApiResponseLike): Promise<void> => {
    try {
      const method = (req.method || 'GET').toUpperCase();
      if (method === 'OPTIONS') {
        res.setHeader('Allow', `${allowedMethod}, OPTIONS`);
        sendJson(res, 200, { ok: true });
        return;
      }
      if (method !== allowedMethod) {
        res.setHeader('Allow', `${allowedMethod}, OPTIONS`);
        sendJson(res, 405, { error: `Method ${method} not allowed. Use ${allowedMethod}.` });
        return;
      }

      if (options?.rateLimit) {
        const limited = checkRateLimit(req);
        if (limited) {
          sendJson(res, limited.status, limited.body);
          return;
        }
      }

      let body: unknown = {};
      if (allowedMethod === 'POST') {
        const parsed = await readJsonBody(req);
        if (!parsed.ok) {
          const status = parsed.error.includes('too large') ? 413 : 400;
          sendJson(res, status, { error: parsed.error });
          return;
        }
        body = parsed.data;
      }

      const result = await fn(req, body);
      sendJson(res, result.status, result.body);
    } catch (error) {
      console.error('Unhandled API handler error:', error);
      sendJson(res, 500, {
        error: 'Internal server error while processing your request. Please try again.',
      });
    }
  };
}
