import { useEffect, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  BookmarkCheck,
  BookmarkPlus,
  Download,
  ExternalLink,
  Leaf,
  Loader2,
  MessageSquare,
  Microscope,
  Search,
  Sprout,
} from 'lucide-react';
import type {
  CropRecord,
  DiseaseAnalysisResult,
  GroundingResult,
  HealthCheckResult,
  ImagePayload,
  Language,
  ReassessmentResult,
  WeatherData,
  WeedAnalysisResult,
} from '../types';
import type { TranslationKey } from '../data/translations';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { downloadAnalysisPdf } from '../utils/pdf';
import { CropSelector } from './CropSelector';
import { ImageCapture } from './ImageCapture';

type ServiceMode = 'disease' | 'weed' | 'health';

interface DetectWorkspaceProps {
  initialMode: ServiceMode;
  crops: CropRecord[];
  preselectedCrop: CropRecord | null;
  language: Language;
  user: User | null;
  locationName?: string;
  weatherSummary?: string;
  weather?: WeatherData | null;
  onSignIn: () => void;
  onContextUpdate: (context: string) => void;
  onOpenAgroBot: () => void;
  t: (key: TranslationKey) => string;
}

const DEFAULT_FIELD_QUESTIONS = [
  { id: 'rain', question: 'Has your farm experienced heavy rainfall recently?', whyItMatters: 'High leaf wetness drives fungal and bacterial spread.' },
  { id: 'waterlog', question: 'Is the soil usually wet or waterlogged?', whyItMatters: 'Saturated roots mimic disease yellowing and wilting.' },
  { id: 'neighbors', question: 'Have you noticed similar symptoms on neighboring plants?', whyItMatters: 'Patterns across plots separate infectious spread from isolated stress.' },
  { id: 'insects', question: 'Are insects damaging your crops?', whyItMatters: 'Chewing pests and sap-suckers spread viruses and cause curling.' },
  { id: 'yellowing', question: 'Have you noticed unusual yellowing of the leaves?', whyItMatters: 'Yellowing can signal nutrient gaps, root rot, or viral infection.' },
  { id: 'fertilizer', question: 'Have you recently applied fertilizer?', whyItMatters: 'Under- or over-application causes leaf burn or chlorosis.' },
  { id: 'spreading', question: 'Is the affected area spreading across the field?', whyItMatters: 'Active expansion indicates ongoing pathogen or pest pressure.' },
  { id: 'history', question: 'Have you observed similar problems in previous growing seasons?', whyItMatters: 'Recurring issues point toward soil-borne inoculum or variety sensitivity.' },
];

export function DetectWorkspace({
  initialMode,
  crops,
  preselectedCrop,
  language,
  user,
  locationName,
  weatherSummary,
  onSignIn,
  onContextUpdate,
  onOpenAgroBot,
  t,
}: DetectWorkspaceProps) {
  const [mode, setMode] = useState<ServiceMode>(initialMode);
  const [selectedCrop, setSelectedCrop] = useState<CropRecord | null>(preselectedCrop);
  const [selectingCrop, setSelectingCrop] = useState(!preselectedCrop);
  const [image, setImage] = useState<ImagePayload | null>(null);
  const [healthNotes, setHealthNotes] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [diseaseResult, setDiseaseResult] = useState<DiseaseAnalysisResult | null>(null);
  const [weedResult, setWeedResult] = useState<WeedAnalysisResult | null>(null);
  const [healthResult, setHealthResult] = useState<HealthCheckResult | null>(null);

  // Questionnaire state
  const [answers, setAnswers] = useState<Record<string, { answer: 'Yes' | 'No' | 'Not Sure'; note: string }>>({});
  const [reassessing, setReassessing] = useState(false);
  const [reassessment, setReassessment] = useState<ReassessmentResult | null>(null);

  // Grounding references state
  const [grounding, setGrounding] = useState<GroundingResult | null>(null);
  const [groundingLoading, setGroundingLoading] = useState(false);

  // Saving state
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (preselectedCrop) {
      setSelectedCrop(preselectedCrop);
      setSelectingCrop(false);
    }
  }, [preselectedCrop]);

  const resetResults = () => {
    setDiseaseResult(null);
    setWeedResult(null);
    setHealthResult(null);
    setReassessment(null);
    setAnswers({});
    setGrounding(null);
    setSavedId(null);
    setError(null);
  };

  const handleModeSwitch = (next: ServiceMode) => {
    setMode(next);
    resetResults();
  };

  const handleAnalyzeDisease = async () => {
    if (!selectedCrop || !image) return;
    setLoading(true);
    resetResults();
    try {
      const resp = await fetch('/api/ai/analyze-disease', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cropName: selectedCrop.name,
          scientificCropName: selectedCrop.scientificName,
          image: { base64Data: image.base64Data, mimeType: image.mimeType },
          language,
          locationName,
          weatherSummary,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Disease analysis failed.');
      }
      const res = data.result as DiseaseAnalysisResult;
      setDiseaseResult(res);
      onContextUpdate(
        `Crop: ${selectedCrop.name}. Disease assessment: ${res.diseaseName} (${res.certaintyLevel}, ${res.severity} severity). Status: ${res.healthStatus}. Explanation: ${res.simpleExplanation}`
      );
      // Automatically pull Google Search plant disease references & image comparison links
      if (res.isRecognizablePlant && res.diseaseName) {
        handleFindReferences(res.diseaseName, 'disease', selectedCrop.name);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze photograph.');
    } finally {
      setLoading(false);
    }
  };

  const handleIdentifyWeed = async () => {
    if (!image) return;
    setLoading(true);
    resetResults();
    try {
      const resp = await fetch('/api/ai/identify-weed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cropName: selectedCrop?.name,
          image: { base64Data: image.base64Data, mimeType: image.mimeType },
          language,
          locationName,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Weed identification failed.');
      }
      const res = data.result as WeedAnalysisResult;
      setWeedResult(res);
      onContextUpdate(
        `Weed identification: ${res.commonName} (${res.scientificName}, ${res.weedCategory}). Invasive: ${res.isPotentiallyInvasive ? 'Yes' : 'No'}. ${res.description}`
      );
      if (res.isRecognizablePlant && res.commonName) {
        handleFindReferences(res.commonName, 'weed', selectedCrop?.name);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to identify weed.');
    } finally {
      setLoading(false);
    }
  };

  const handleHealthCheck = async () => {
    if (!selectedCrop) return;
    if (!image && healthNotes.trim().length < 5) {
      setError('Please upload a photograph or describe what you observe in the field.');
      return;
    }
    setLoading(true);
    resetResults();
    try {
      const resp = await fetch('/api/ai/health-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cropName: selectedCrop.name,
          image: image ? { base64Data: image.base64Data, mimeType: image.mimeType } : undefined,
          observedNotes: healthNotes.trim() || undefined,
          language,
          locationName,
          weatherSummary,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Farm health check failed.');
      }
      const res = data.result as HealthCheckResult;
      setHealthResult(res);
      onContextUpdate(
        `Complete Farm Health Check on ${selectedCrop.name}: ${res.problemTitle} (${res.primaryCategory}). Summary: ${res.summary}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete farm health check.');
    } finally {
      setLoading(false);
    }
  };

  const handleReassess = async () => {
    if (!diseaseResult || !selectedCrop) return;
    const questions =
      diseaseResult.followUpQuestions?.length > 0
        ? diseaseResult.followUpQuestions
        : DEFAULT_FIELD_QUESTIONS;

    const payloadAnswers = questions
      .filter((q) => answers[q.id]?.answer)
      .map((q) => ({
        question: q.question,
        answer: answers[q.id].answer,
        note: answers[q.id].note?.trim() || undefined,
      }));

    if (payloadAnswers.length === 0) {
      setError('Please answer at least one field question before reassessing.');
      return;
    }

    setReassessing(true);
    setError(null);
    try {
      const resp = await fetch('/api/ai/reassess', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cropName: selectedCrop.name,
          language,
          initialDiagnosis: {
            diseaseName: diseaseResult.diseaseName,
            diseaseCategory: diseaseResult.diseaseCategory,
            healthStatus: diseaseResult.healthStatus,
            explanation: diseaseResult.simpleExplanation,
            possibleCauses: diseaseResult.possibleCauses,
          },
          answers: payloadAnswers,
          weatherSummary,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Reassessment failed.');
      }
      setReassessment(data.result as ReassessmentResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reassess causes.');
    } finally {
      setReassessing(false);
    }
  };

  const handleFindReferences = async (
    queryText: string,
    kind: 'disease' | 'weed' | 'problem',
    cropOverride?: string
  ) => {
    const cropLabel = cropOverride || selectedCrop?.name || '';
    const imageQuery = encodeURIComponent(
      `${cropLabel ? `${cropLabel} ` : ''}${queryText} plant ${kind} symptoms photos`
    );
    const immediateLinks: GroundingResult = {
      summary: '',
      sources: [],
      googleImagesUrl: `https://www.google.com/search?tbm=isch&q=${imageQuery}`,
      googleSearchUrl: `https://www.google.com/search?q=${imageQuery}`,
      note: 'Fetching verified research guides from Google...',
    };
    setGrounding(immediateLinks);
    setGroundingLoading(true);
    try {
      const resp = await fetch('/api/ai/grounding-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: queryText,
          cropName: cropLabel || undefined,
          kind,
          language,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Reference search failed.');
      }
      setGrounding(data as GroundingResult);
    } catch (err) {
      setGrounding({
        ...immediateLinks,
        note: err instanceof Error
          ? `${err.message} You can still compare photos directly on Google Images above.`
          : 'You can compare photos directly on Google Images above.',
      });
    } finally {
      setGroundingLoading(false);
    }
  };

  const handleSaveAnalysis = async () => {
    if (!user) {
      onSignIn();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      let payload: Record<string, unknown> | null = null;
      if (diseaseResult && selectedCrop) {
        payload = {
          ownerId: user.uid,
          type: 'disease',
          cropName: selectedCrop.name.slice(0, 120),
          title: diseaseResult.diseaseName.slice(0, 200),
          scientificName: (diseaseResult.scientificName || '').slice(0, 160),
          certaintyLevel: diseaseResult.certaintyLevel,
          severity: diseaseResult.severity,
          confidencePercent: Math.max(0, Math.min(85, diseaseResult.confidencePercent || 0)),
          language,
          summary: (reassessment?.refinedSummary || diseaseResult.simpleExplanation).slice(0, 2500),
          recommendations: [
            ...(diseaseResult.immediateActions || []),
            ...(diseaseResult.prevention || []),
          ]
            .slice(0, 12)
            .map((s) => s.slice(0, 240)),
          locationName: (locationName || '').slice(0, 120),
          isSample: false,
          createdAt: serverTimestamp(),
        };
      } else if (weedResult) {
        payload = {
          ownerId: user.uid,
          type: 'weed',
          cropName: (selectedCrop?.name || 'General Field').slice(0, 120),
          title: weedResult.commonName.slice(0, 200),
          scientificName: (weedResult.scientificName || '').slice(0, 160),
          certaintyLevel: weedResult.certaintyLevel,
          severity: weedResult.isPotentiallyInvasive ? 'high' : 'moderate',
          confidencePercent: Math.max(0, Math.min(85, weedResult.confidencePercent || 0)),
          language,
          summary: weedResult.description.slice(0, 2500),
          recommendations: [
            ...(weedResult.mechanicalControl || []),
            ...(weedResult.culturalControl || []),
          ]
            .slice(0, 12)
            .map((s) => s.slice(0, 240)),
          locationName: (locationName || '').slice(0, 120),
          isSample: false,
          createdAt: serverTimestamp(),
        };
      } else if (healthResult && selectedCrop) {
        payload = {
          ownerId: user.uid,
          type: 'health_check',
          cropName: selectedCrop.name.slice(0, 120),
          title: healthResult.problemTitle.slice(0, 200),
          scientificName: healthResult.primaryCategory.slice(0, 160),
          certaintyLevel: healthResult.certaintyLevel,
          severity: 'moderate',
          confidencePercent: 0,
          language,
          summary: healthResult.summary.slice(0, 2500),
          recommendations: (healthResult.practicalSolutions || []).slice(0, 12).map((s) => s.slice(0, 240)),
          locationName: (locationName || '').slice(0, 120),
          isSample: false,
          createdAt: serverTimestamp(),
        };
      }

      if (!payload) return;
      const ref = await addDoc(collection(db, 'analyses'), payload);
      setSavedId(ref.id);
    } catch (err) {
      setError('Could not save report to your account. Please confirm you are signed in.');
      handleFirestoreError(err, OperationType.CREATE, 'analyses');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPdf = () => {
    if (diseaseResult && selectedCrop) {
      downloadAnalysisPdf({
        subtitle: 'Crop Disease Detection Report',
        title: diseaseResult.diseaseName,
        cropName: selectedCrop.name,
        scientificName: diseaseResult.scientificName,
        certaintyLevel: diseaseResult.certaintyLevel,
        severity: diseaseResult.severity,
        confidencePercent: diseaseResult.confidencePercent,
        locationName,
        summary: reassessment?.refinedSummary || diseaseResult.simpleExplanation,
        sections: [
          { heading: 'Visible Symptoms', items: diseaseResult.visibleSymptoms },
          { heading: 'Possible Causes', items: diseaseResult.possibleCauses },
          ...(reassessment
            ? [
                {
                  heading: 'Most Consistent Causes (After Field Questions)',
                  items: reassessment.mostConsistentCauses.map((c) => `${c.cause}: ${c.evidence}`),
                },
                { heading: 'Next Field Investigations', items: reassessment.nextInvestigations },
              ]
            : []),
          { heading: 'Immediate Actions', items: diseaseResult.immediateActions },
          { heading: 'Agricultural Management', items: diseaseResult.agriculturalManagement },
          { heading: 'Biological & Non-Chemical Control', items: diseaseResult.biologicalControl },
          { heading: 'Chemical Treatment Guidance', items: [diseaseResult.chemicalTreatmentGuidance] },
          { heading: 'Prevention', items: diseaseResult.prevention },
        ],
      });
    } else if (weedResult) {
      downloadAnalysisPdf({
        subtitle: 'AI Weed Identification Report',
        title: weedResult.commonName,
        cropName: selectedCrop?.name || 'General Field',
        scientificName: weedResult.scientificName,
        certaintyLevel: weedResult.certaintyLevel,
        severity: weedResult.isPotentiallyInvasive ? 'Invasive risk' : 'Standard weed',
        confidencePercent: weedResult.confidencePercent,
        locationName,
        summary: weedResult.description,
        sections: [
          { heading: 'Distinguishing Characteristics', items: weedResult.distinguishingCharacteristics },
          { heading: 'Similar-Looking Species', items: weedResult.similarSpecies },
          { heading: 'Competition & Yield Impact', items: [weedResult.competitionMechanism, weedResult.yieldImpact] },
          { heading: 'Mechanical Control', items: weedResult.mechanicalControl },
          { heading: 'Cultural Control', items: weedResult.culturalControl },
          { heading: 'Biological Control', items: weedResult.biologicalControl },
          { heading: 'Integrated Weed Management', items: weedResult.integratedManagement },
        ],
      });
    } else if (healthResult && selectedCrop) {
      downloadAnalysisPdf({
        subtitle: 'Complete Farm Health Check Report',
        title: healthResult.problemTitle,
        cropName: selectedCrop.name,
        scientificName: healthResult.primaryCategory,
        certaintyLevel: healthResult.certaintyLevel,
        locationName,
        summary: healthResult.summary,
        sections: [
          { heading: 'Symptoms Observed', items: healthResult.symptomsObserved },
          { heading: 'Possible Causes', items: healthResult.possibleCauses },
          { heading: 'Lab / Soil Testing Note', items: [healthResult.labTestRecommendation] },
          { heading: 'How to Investigate Further', items: healthResult.howToInvestigateFurther },
          { heading: 'Practical Solutions', items: healthResult.practicalSolutions },
          { heading: 'Prevention', items: healthResult.prevention },
        ],
      });
    }
  };

  const activeQuestions =
    diseaseResult?.followUpQuestions?.length
      ? diseaseResult.followUpQuestions
      : DEFAULT_FIELD_QUESTIONS;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 lg:py-12 space-y-8">
      {/* Service Switcher */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
            {mode === 'disease'
              ? t('serviceDisease')
              : mode === 'weed'
              ? t('serviceWeed')
              : t('serviceHealth')}
          </h1>
          <p className="mt-1.5 text-sm text-[#4F6258] dark:text-[#A3B4AA]">
            {t('lowBandwidthHint')}
            {locationName ? ` · ${locationName}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#E8EFE9] dark:bg-[#14221B] overflow-x-auto">
          {[
            { id: 'disease' as ServiceMode, icon: Microscope, label: t('serviceDisease') },
            { id: 'weed' as ServiceMode, icon: Leaf, label: t('serviceWeed') },
            { id: 'health' as ServiceMode, icon: Sprout, label: t('serviceHealth') },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleModeSwitch(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                mode === tab.id
                  ? 'bg-white dark:bg-[#1E3328] text-[#143628] dark:text-[#ECF2EE] shadow-sm'
                  : 'text-[#485C52] dark:text-[#A3B4AA] hover:text-[#143628] dark:hover:text-[#ECF2EE]'
              }`}
            >
              <tab.icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Step 1: Mandatory Crop Selection (for disease & health; optional context for weeds) */}
      {(mode !== 'weed' || selectedCrop || selectingCrop) && (
        <section className="rounded-2xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] p-5 sm:p-7">
          {!selectingCrop && selectedCrop ? (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs text-[#54675D] dark:text-[#9EB0A6]">
                  {t('selectedLabel')}
                </div>
                <div className="text-xl font-semibold text-[#143628] dark:text-[#ECF2EE] mt-0.5">
                  {selectedCrop.localizedNames?.[language] && language !== 'en'
                    ? `${selectedCrop.localizedNames[language]} (${selectedCrop.name})`
                    : selectedCrop.name}
                </div>
                <div className="text-xs font-mono italic text-[#5B6F64] dark:text-[#96ABA0]">
                  {selectedCrop.scientificName} · {selectedCrop.category}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectingCrop(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-[#CFD8D1] dark:border-[#2A3F34] text-[#143628] dark:text-[#ECF2EE] hover:bg-[#F2F6F3] dark:hover:bg-[#18261E] cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {t('changeCrop')}
              </button>
            </div>
          ) : (
            <CropSelector
              crops={crops}
              selectedCrop={selectedCrop}
              onSelect={(crop) => {
                setSelectedCrop(crop);
                setSelectingCrop(false);
                resetResults();
              }}
              language={language}
              t={t}
            />
          )}
        </section>
      )}

      {/* Step 2: Photo Capture / Upload */}
      {(mode === 'weed' || (selectedCrop && !selectingCrop)) && (
        <section className="rounded-2xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold font-sans text-[#143628] dark:text-[#ECF2EE]">
              {mode === 'health'
                ? 'Step 2: Photograph (Optional) & Field Observations'
                : mode === 'weed'
                ? 'Photograph or Upload the Weed'
                : 'Step 2: Photograph or Upload the Affected Plant'}
            </h2>
            {mode === 'weed' && !selectedCrop && !selectingCrop && (
              <button
                type="button"
                onClick={() => setSelectingCrop(true)}
                className="text-xs font-semibold text-[#2E7D4F] dark:text-[#7CD09E] hover:underline cursor-pointer"
              >
                + Add surrounding crop context (optional)
              </button>
            )}
          </div>

          <ImageCapture image={image} onImageChange={(p) => { setImage(p); setError(null); }} t={t} />

          {mode === 'health' && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#35483E] dark:text-[#C4D1C9]">
                Describe yellowing, wilting, soil texture, drainage, pests, germination, or growth issues
              </label>
              <textarea
                rows={3}
                value={healthNotes}
                onChange={(e) => setHealthNotes(e.target.value)}
                placeholder="Example: Lower maize leaves turning pale yellow from the tip downward after two weeks of heavy rain on sloped red soil..."
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#CFD8D1] dark:border-[#24372D] bg-[#F8FAF8] dark:bg-[#0D1611] text-[#14201A] dark:text-[#ECF2EE]"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {mode === 'disease' && (
              <button
                type="button"
                disabled={!selectedCrop || !image || loading}
                onClick={handleAnalyzeDisease}
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-lg bg-[#143628] text-white font-semibold text-sm hover:bg-[#1B4A36] dark:bg-[#2E7D4F] dark:hover:bg-[#3A9660] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Microscope className="w-4 h-4" />}
                {loading ? t('analyzingLabel') : t('analyzeBtn')}
              </button>
            )}
            {mode === 'weed' && (
              <button
                type="button"
                disabled={!image || loading}
                onClick={handleIdentifyWeed}
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-lg bg-[#143628] text-white font-semibold text-sm hover:bg-[#1B4A36] dark:bg-[#2E7D4F] dark:hover:bg-[#3A9660] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Leaf className="w-4 h-4" />}
                {loading ? t('analyzingLabel') : t('identifyWeedBtn')}
              </button>
            )}
            {mode === 'health' && (
              <button
                type="button"
                disabled={!selectedCrop || loading}
                onClick={handleHealthCheck}
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-lg bg-[#143628] text-white font-semibold text-sm hover:bg-[#1B4A36] dark:bg-[#2E7D4F] dark:hover:bg-[#3A9660] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sprout className="w-4 h-4" />}
                {loading ? t('analyzingLabel') : t('runHealthCheckBtn')}
              </button>
            )}
          </div>
        </section>
      )}

      {error && (
        <div className="rounded-xl border border-[#E5B9B3] dark:border-[#5C312C] bg-[#FDF2F1] dark:bg-[#261614] p-4 flex items-start gap-3 text-sm text-[#8F2D22] dark:text-[#F4A59B]">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* DISEASE DETECTION RESULTS */}
      {diseaseResult && (
        <div className="space-y-6">
          {(!diseaseResult.isRecognizablePlant || !diseaseResult.imageQualitySufficient) && (
            <div className="rounded-xl border border-[#E6CE8C] dark:border-[#5A491D] bg-[#FCF7E8] dark:bg-[#221D11] p-5 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#9C720A] dark:text-[#E5B942] shrink-0 mt-0.5" />
              <div className="space-y-1 text-sm text-[#57410A] dark:text-[#F0DC9E]">
                <div className="font-semibold">
                  {!diseaseResult.isRecognizablePlant
                    ? 'No recognizable crop or plant detected'
                    : 'Image quality may limit accurate assessment'}
                </div>
                <p>{diseaseResult.qualityFeedback}</p>
              </div>
            </div>
          )}

          {/* Identification Summary Card */}
          <section className="rounded-2xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5EAE6] dark:border-[#1E2E26] pb-5">
              <div className="space-y-1.5">
                <div className="text-xs text-[#54675D] dark:text-[#9EB0A6]">
                  <span>{selectedCrop?.name}</span>
                  <span className="mx-1.5">·</span>
                  <span className="capitalize">{diseaseResult.diseaseCategory}</span>
                  <span className="mx-1.5">·</span>
                  <span className="capitalize font-medium text-[#143628] dark:text-[#7CD09E]">
                    {diseaseResult.certaintyLevel} assessment
                  </span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
                  {diseaseResult.diseaseName}
                </h2>
                {diseaseResult.scientificName && (
                  <p className="text-xs font-mono italic text-[#5B6F64] dark:text-[#96ABA0]">
                    {diseaseResult.scientificName} · Affected part: {diseaseResult.affectedPlantPart}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-6 text-right">
                <div>
                  <div className="text-xs text-[#5B6F64] dark:text-[#96ABA0]">Est. Confidence</div>
                  <div className="font-display text-2xl font-semibold tabular-nums text-[#143628] dark:text-[#7CD09E]">
                    {diseaseResult.confidencePercent > 0 ? `${diseaseResult.confidencePercent}%` : 'Uncertain'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#5B6F64] dark:text-[#96ABA0]">Severity</div>
                  <div className="text-base font-semibold capitalize text-[#143628] dark:text-[#ECF2EE]">
                    {diseaseResult.severity}
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[#143628] dark:text-[#ECF2EE]">
                {t('resultExplanation')}
              </h3>
              <p className="text-sm text-[#35483E] dark:text-[#C4D1C9] leading-relaxed">
                {diseaseResult.simpleExplanation}
              </p>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <h3 className="text-sm font-semibold text-[#143628] dark:text-[#ECF2EE] mb-2">
                  {t('resultSymptoms')}
                </h3>
                <ul className="space-y-1.5 text-sm text-[#3B4E44] dark:text-[#BACAC0] list-disc pl-5">
                  {diseaseResult.visibleSymptoms.map((item, i) => <li key={i}>{item}</li>)}
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#143628] dark:text-[#ECF2EE] mb-2">
                  {t('resultCauses')}
                </h3>
                <ul className="space-y-1.5 text-sm text-[#3B4E44] dark:text-[#BACAC0] list-disc pl-5">
                  {diseaseResult.possibleCauses.map((item, i) => <li key={i}>{item}</li>)}
                </ul>
              </div>
            </div>

            {diseaseResult.alternativeDiagnoses?.length > 0 && (
              <div className="border-t border-[#E5EAE6] dark:border-[#1E2E26] pt-5">
                <h3 className="text-sm font-semibold text-[#143628] dark:text-[#ECF2EE] mb-2.5">
                  {t('resultAlternatives')}
                </h3>
                <div className="grid sm:grid-cols-2 gap-3">
                  {diseaseResult.alternativeDiagnoses.map((alt, i) => (
                    <div
                      key={i}
                      className="p-3.5 rounded-lg bg-[#F5F8F5] dark:bg-[#15221B] text-sm"
                    >
                      <div className="font-semibold text-[#143628] dark:text-[#ECF2EE]">{alt.name}</div>
                      <p className="text-xs text-[#4F6258] dark:text-[#A3B4AA] mt-0.5">{alt.likelihoodNote}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <p className="text-xs text-[#5B6F64] dark:text-[#96ABA0] bg-[#F5F8F5] dark:bg-[#15221B] p-3.5 rounded-lg">
              {t('uncertaintyNote')}
              {diseaseResult.requiresExpertInspection && diseaseResult.expertInspectionReason
                ? ` ${diseaseResult.expertInspectionReason}`
                : ''}
            </p>
          </section>

          {/* INTERACTIVE POSSIBLE-CAUSE QUESTIONNAIRE */}
          {diseaseResult.isRecognizablePlant && (
            <section className="rounded-2xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] p-6 sm:p-8 space-y-5">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
                  {t('questionnaireTitle')}
                </h2>
                <p className="mt-1 text-sm text-[#4F6258] dark:text-[#A3B4AA]">
                  {t('questionnaireSubtitle')}
                </p>
              </div>

              <div className="divide-y divide-[#E5EAE6] dark:divide-[#1E2E26]">
                {activeQuestions.map((q, idx) => {
                  const current = answers[q.id];
                  return (
                    <div key={q.id} className="py-4 space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="text-sm font-semibold text-[#143628] dark:text-[#ECF2EE]">
                            {idx + 1}. {q.question}
                          </div>
                          <div className="text-xs text-[#5B6F64] dark:text-[#96ABA0]">
                            {q.whyItMatters}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {(['Yes', 'No', 'Not Sure'] as const).map((opt) => {
                            const label = opt === 'Yes' ? t('yes') : opt === 'No' ? t('no') : t('notSure');
                            const selected = current?.answer === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() =>
                                  setAnswers((prev) => ({
                                    ...prev,
                                    [q.id]: { answer: opt, note: prev[q.id]?.note || '' },
                                  }))
                                }
                                className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                                  selected
                                    ? 'bg-[#143628] text-white border-[#143628] dark:bg-[#2E7D4F] dark:border-[#2E7D4F]'
                                    : 'border-[#CFD8D1] dark:border-[#2A3F34] text-[#35483E] dark:text-[#C4D1C9] hover:border-[#2E7D4F]'
                                }`}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      {current?.answer && (
                        <input
                          type="text"
                          value={current.note}
                          onChange={(e) =>
                            setAnswers((prev) => ({
                              ...prev,
                              [q.id]: { answer: current.answer, note: e.target.value },
                            }))
                          }
                          placeholder={t('addOptionalNote')}
                          className="w-full sm:max-w-lg px-3 py-2 text-xs rounded-lg border border-[#D4DDD6] dark:border-[#24372D] bg-[#F8FAF8] dark:bg-[#0D1611] text-[#14201A] dark:text-[#ECF2EE]"
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={reassessing}
                onClick={handleReassess}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#2E7D4F] text-white text-sm font-semibold hover:bg-[#1B4A36] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {reassessing && <Loader2 className="w-4 h-4 animate-spin" />}
                {reassessing ? t('reassessingLabel') : t('submitAnswers')}
              </button>

              {reassessment && (
                <div className="mt-4 rounded-xl bg-[#F2F7F3] dark:bg-[#14241B] p-5 sm:p-6 space-y-5 border border-[#C9DBD0] dark:border-[#254031]">
                  <div className="space-y-1.5">
                    <h3 className="text-base font-semibold text-[#143628] dark:text-[#ECF2EE]">
                      {t('refinedTitle')}
                    </h3>
                    <p className="text-sm text-[#31443A] dark:text-[#C5D4CB] leading-relaxed">
                      {reassessment.refinedSummary}
                    </p>
                  </div>

                  <div className="grid md:grid-cols-2 gap-5">
                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold text-[#143628] dark:text-[#7CD09E]">
                        {t('mostConsistent')}
                      </h4>
                      {reassessment.mostConsistentCauses.map((c, i) => (
                        <div key={i} className="text-sm bg-white dark:bg-[#0F1914] p-3 rounded-lg border border-[#DCE6DF] dark:border-[#21332A]">
                          <div className="font-semibold text-[#143628] dark:text-[#ECF2EE]">{c.cause}</div>
                          <p className="text-xs text-[#4F6258] dark:text-[#A3B4AA] mt-0.5">{c.evidence}</p>
                        </div>
                      ))}
                    </div>
                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold text-[#6E5438] dark:text-[#DFB67E]">
                        {t('lessLikely')}
                      </h4>
                      {reassessment.lessLikelyCauses.map((c, i) => (
                        <div key={i} className="text-sm bg-white dark:bg-[#0F1914] p-3 rounded-lg border border-[#DCE6DF] dark:border-[#21332A]">
                          <div className="font-semibold text-[#143628] dark:text-[#ECF2EE]">{c.cause}</div>
                          <p className="text-xs text-[#4F6258] dark:text-[#A3B4AA] mt-0.5">{c.reason}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="grid md:grid-cols-2 gap-5 text-sm">
                    <div>
                      <h4 className="text-xs font-semibold text-[#143628] dark:text-[#ECF2EE] mb-1.5">
                        {t('additionalInfo')}
                      </h4>
                      <ul className="list-disc pl-5 space-y-1 text-[#3B4E44] dark:text-[#BACAC0]">
                        {reassessment.additionalInfoNeeded.map((item, i) => <li key={i}>{item}</li>)}
                      </ul>
                    </div>
                    <div>
                      <h4 className="text-xs font-semibold text-[#143628] dark:text-[#ECF2EE] mb-1.5">
                        {t('nextInvestigations')}
                      </h4>
                      <ul className="list-disc pl-5 space-y-1 text-[#3B4E44] dark:text-[#BACAC0]">
                        {reassessment.nextInvestigations.map((item, i) => <li key={i}>{item}</li>)}
                      </ul>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* TREATMENT & SOLUTION GUIDE */}
          <section className="rounded-2xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] p-6 sm:p-8 space-y-6">
            <h2 className="font-display text-2xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
              Treatment &amp; Prevention Guide
            </h2>
            <div className="grid md:grid-cols-2 gap-6 text-sm">
              <div className="space-y-2">
                <h3 className="font-semibold text-[#143628] dark:text-[#ECF2EE]">{t('resultImmediate')}</h3>
                <ul className="list-disc pl-5 space-y-1.5 text-[#3B4E44] dark:text-[#BACAC0]">
                  {diseaseResult.immediateActions.map((item, i) => <li key={i}>{item}</li>)}
                </ul>
              </div>
              <div className="space-y-2">
                <h3 className="font-semibold text-[#143628] dark:text-[#ECF2EE]">{t('resultManagement')}</h3>
                <ul className="list-disc pl-5 space-y-1.5 text-[#3B4E44] dark:text-[#BACAC0]">
                  {diseaseResult.agriculturalManagement.map((item, i) => <li key={i}>{item}</li>)}
                </ul>
              </div>
              <div className="space-y-2">
                <h3 className="font-semibold text-[#143628] dark:text-[#ECF2EE]">{t('resultBiological')}</h3>
                <ul className="list-disc pl-5 space-y-1.5 text-[#3B4E44] dark:text-[#BACAC0]">
                  {diseaseResult.biologicalControl.map((item, i) => <li key={i}>{item}</li>)}
                </ul>
              </div>
              <div className="space-y-2">
                <h3 className="font-semibold text-[#143628] dark:text-[#ECF2EE]">{t('resultPrevention')}</h3>
                <ul className="list-disc pl-5 space-y-1.5 text-[#3B4E44] dark:text-[#BACAC0]">
                  {diseaseResult.prevention.map((item, i) => <li key={i}>{item}</li>)}
                </ul>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#F8F5EE] dark:bg-[#1E1A12] border border-[#E4DAC3] dark:border-[#3E3521] space-y-1.5">
              <h3 className="text-sm font-semibold text-[#5E452C] dark:text-[#E7CA8E]">
                {t('resultChemical')}
              </h3>
              <p className="text-sm text-[#4F3B26] dark:text-[#DBCBA8] leading-relaxed">
                {diseaseResult.chemicalTreatmentGuidance}
              </p>
            </div>

            <ActionBar
              savedId={savedId}
              saving={saving}
              groundingLoading={groundingLoading}
              onSave={handleSaveAnalysis}
              onPdf={handleDownloadPdf}
              onSearch={() => handleFindReferences(diseaseResult.diseaseName, 'disease')}
              onAskBot={onOpenAgroBot}
              t={t}
            />
          </section>
        </div>
      )}

      {/* WEED IDENTIFICATION RESULTS */}
      {weedResult && (
        <section className="rounded-2xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5EAE6] dark:border-[#1E2E26] pb-5">
            <div className="space-y-1.5">
              <div className="text-xs text-[#54675D] dark:text-[#9EB0A6]">
                <span className="capitalize">{weedResult.weedCategory}</span>
                <span className="mx-1.5">·</span>
                <span>Family: {weedResult.weedFamily}</span>
                <span className="mx-1.5">·</span>
                <span>{weedResult.isPotentiallyInvasive ? 'Potentially invasive' : 'Common weed'}</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
                {weedResult.commonName}
              </h2>
              <p className="text-xs font-mono italic text-[#5B6F64] dark:text-[#96ABA0]">
                {weedResult.scientificName} · Certainty: {weedResult.certaintyLevel}
              </p>
            </div>
            <div className="text-right">
              <div className="text-xs text-[#5B6F64] dark:text-[#96ABA0]">Est. Confidence</div>
              <div className="font-display text-2xl font-semibold tabular-nums text-[#143628] dark:text-[#7CD09E]">
                {weedResult.confidencePercent > 0 ? `${weedResult.confidencePercent}%` : 'Uncertain'}
              </div>
            </div>
          </div>

          <p className="text-sm text-[#35483E] dark:text-[#C4D1C9] leading-relaxed">
            {weedResult.description}
          </p>

          <div className="grid md:grid-cols-2 gap-6 text-sm">
            <div>
              <h3 className="font-semibold text-[#143628] dark:text-[#ECF2EE] mb-2">Distinguishing Characteristics</h3>
              <ul className="list-disc pl-5 space-y-1 text-[#3B4E44] dark:text-[#BACAC0]">
                {weedResult.distinguishingCharacteristics.map((item, i) => <li key={i}>{item}</li>)}
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-[#143628] dark:text-[#ECF2EE] mb-2">Similar-Looking Species</h3>
              <ul className="list-disc pl-5 space-y-1 text-[#3B4E44] dark:text-[#BACAC0]">
                {weedResult.similarSpecies.map((item, i) => <li key={i}>{item}</li>)}
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-[#143628] dark:text-[#ECF2EE] mb-2">How It Competes &amp; Yield Impact</h3>
              <p className="text-[#3B4E44] dark:text-[#BACAC0] mb-1">{weedResult.competitionMechanism}</p>
              <p className="text-[#3B4E44] dark:text-[#BACAC0]">{weedResult.yieldImpact}</p>
            </div>
            <div>
              <h3 className="font-semibold text-[#143628] dark:text-[#ECF2EE] mb-2">Common Crops &amp; Environments</h3>
              <ul className="list-disc pl-5 space-y-1 text-[#3B4E44] dark:text-[#BACAC0]">
                {weedResult.commonCropsAndEnvironments.map((item, i) => <li key={i}>{item}</li>)}
              </ul>
            </div>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5 border-t border-[#E5EAE6] dark:border-[#1E2E26] pt-5 text-sm">
            {[
              { title: 'Mechanical Control', items: weedResult.mechanicalControl },
              { title: 'Cultural Control', items: weedResult.culturalControl },
              { title: 'Biological Control', items: weedResult.biologicalControl },
              { title: 'Integrated Management', items: weedResult.integratedManagement },
            ].map((col) => (
              <div key={col.title}>
                <h4 className="font-semibold text-[#143628] dark:text-[#ECF2EE] mb-2">{col.title}</h4>
                <ul className="list-disc pl-4 space-y-1 text-xs text-[#3B4E44] dark:text-[#BACAC0]">
                  {col.items.map((item, i) => <li key={i}>{item}</li>)}
                </ul>
              </div>
            ))}
          </div>

          <ActionBar
            savedId={savedId}
            saving={saving}
            groundingLoading={groundingLoading}
            onSave={handleSaveAnalysis}
            onPdf={handleDownloadPdf}
            onSearch={() => handleFindReferences(weedResult.commonName, 'weed')}
            onAskBot={onOpenAgroBot}
            t={t}
          />
        </section>
      )}

      {/* HEALTH CHECK RESULTS */}
      {healthResult && (
        <section className="rounded-2xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] p-6 sm:p-8 space-y-6">
          <div className="border-b border-[#E5EAE6] dark:border-[#1E2E26] pb-4 space-y-1.5">
            <div className="text-xs text-[#54675D] dark:text-[#9EB0A6]">
              <span>{selectedCrop?.name}</span>
              <span className="mx-1.5">·</span>
              <span>{healthResult.primaryCategory}</span>
              <span className="mx-1.5">·</span>
              <span className="capitalize">{healthResult.certaintyLevel} assessment</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
              {healthResult.problemTitle}
            </h2>
            <p className="text-sm text-[#35483E] dark:text-[#C4D1C9] leading-relaxed">
              {healthResult.summary}
            </p>
          </div>

          {healthResult.requiresSoilOrLabTest && (
            <div className="p-4 rounded-xl bg-[#F8F5EE] dark:bg-[#1E1A12] border border-[#E4DAC3] dark:border-[#3E3521] text-sm text-[#4F3B26] dark:text-[#DBCBA8]">
              <strong className="block text-[#5E452C] dark:text-[#E7CA8E] mb-1">
                Soil or Laboratory Confirmation Recommended
              </strong>
              {healthResult.labTestRecommendation}
            </div>
          )}

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {healthResult.riskFactors.map((rf, i) => (
              <div key={i} className="p-4 rounded-xl border border-[#E0E7E1] dark:border-[#22342A] bg-[#F7FAF7] dark:bg-[#142019]">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold text-[#143628] dark:text-[#ECF2EE]">{rf.factor}</span>
                  <span className="text-xs capitalize text-[#5B6F64] dark:text-[#96ABA0]">{rf.level}</span>
                </div>
                <p className="text-xs text-[#4F6258] dark:text-[#A3B4AA] mt-1">{rf.note}</p>
              </div>
            ))}
          </div>

          <div className="grid md:grid-cols-2 gap-6 text-sm">
            <div>
              <h3 className="font-semibold text-[#143628] dark:text-[#ECF2EE] mb-2">How to Investigate Further</h3>
              <ul className="list-disc pl-5 space-y-1.5 text-[#3B4E44] dark:text-[#BACAC0]">
                {healthResult.howToInvestigateFurther.map((item, i) => <li key={i}>{item}</li>)}
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-[#143628] dark:text-[#ECF2EE] mb-2">Practical Solutions</h3>
              <ul className="list-disc pl-5 space-y-1.5 text-[#3B4E44] dark:text-[#BACAC0]">
                {healthResult.practicalSolutions.map((item, i) => <li key={i}>{item}</li>)}
              </ul>
            </div>
          </div>

          <ActionBar
            savedId={savedId}
            saving={saving}
            groundingLoading={groundingLoading}
            onSave={handleSaveAnalysis}
            onPdf={handleDownloadPdf}
            onSearch={() => handleFindReferences(healthResult.problemTitle, 'problem')}
            onAskBot={onOpenAgroBot}
            t={t}
          />
        </section>
      )}

      {/* GOOGLE SEARCH GROUNDING REFERENCES & GOOGLE IMAGES */}
      {(grounding || groundingLoading) && (
        <section className="rounded-2xl border border-[#DCE3DD] dark:border-[#213229] bg-white dark:bg-[#111B16] p-6 sm:p-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-xl font-semibold text-[#143628] dark:text-[#ECF2EE]">
              Google Plant Disease References &amp; Comparison Photos
            </h3>
            {grounding?.googleImagesUrl && (
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={grounding.googleImagesUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#143628] dark:bg-[#2E7D4F] text-white hover:bg-[#1B4A36] transition-colors"
                >
                  Compare on Google Images
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                {grounding.googleSearchUrl && (
                  <a
                    href={grounding.googleSearchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#CFD8D1] dark:border-[#2A3F34] text-[#143628] dark:text-[#ECF2EE]"
                  >
                    More on Google
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            )}
          </div>

          {groundingLoading && (
            <div className="flex items-center gap-2 text-sm text-[#54675D] dark:text-[#9EB0A6]">
              <Loader2 className="w-4 h-4 animate-spin" />
              Fetching verified research guides from Google (comparison photo links above are ready now)...
            </div>
          )}

          {grounding && (
            <>
              {grounding.summary && (
                <p className="text-sm text-[#35483E] dark:text-[#C4D1C9] whitespace-pre-line leading-relaxed">
                  {grounding.summary}
                </p>
              )}
              {grounding.sources.length > 0 && (
                <div className="grid sm:grid-cols-2 gap-3 pt-2">
                  {grounding.sources.map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3.5 rounded-lg border border-[#D4DDD6] dark:border-[#24372D] hover:border-[#2E7D4F] flex items-center justify-between gap-3 text-sm transition-colors"
                    >
                      <span className="truncate font-medium text-[#143628] dark:text-[#7CD09E]">
                        {src.title}
                      </span>
                      <ExternalLink className="w-4 h-4 shrink-0 text-[#5B6F64]" />
                    </a>
                  ))}
                </div>
              )}
              {!groundingLoading && grounding.note && (
                <p className="text-xs text-[#5B6F64] dark:text-[#96ABA0]">{grounding.note}</p>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}

function ActionBar({
  savedId,
  saving,
  groundingLoading,
  onSave,
  onPdf,
  onSearch,
  onAskBot,
  t,
}: {
  savedId: string | null;
  saving: boolean;
  groundingLoading: boolean;
  onSave: () => void;
  onPdf: () => void;
  onSearch: () => void;
  onAskBot: () => void;
  t: (key: TranslationKey) => string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[#E5EAE6] dark:border-[#1E2E26]">
      <button
        type="button"
        disabled={saving || Boolean(savedId)}
        onClick={onSave}
        className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#143628] text-white hover:bg-[#1B4A36] dark:bg-[#2E7D4F] disabled:opacity-70 cursor-pointer"
      >
        {savedId ? <BookmarkCheck className="w-4 h-4" /> : <BookmarkPlus className="w-4 h-4" />}
        {savedId ? t('savedReport') : saving ? 'Saving...' : t('saveReport')}
      </button>

      <button
        type="button"
        onClick={onPdf}
        className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border border-[#CFD8D1] dark:border-[#2A3F34] text-[#143628] dark:text-[#ECF2EE] hover:bg-[#F2F6F3] dark:hover:bg-[#18261E] cursor-pointer"
      >
        <Download className="w-4 h-4" />
        {t('downloadPdf')}
      </button>

      <button
        type="button"
        disabled={groundingLoading}
        onClick={onSearch}
        className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border border-[#CFD8D1] dark:border-[#2A3F34] text-[#143628] dark:text-[#ECF2EE] hover:bg-[#F2F6F3] dark:hover:bg-[#18261E] cursor-pointer"
      >
        {groundingLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
        {groundingLoading ? t('searchingReferences') : t('searchReferences')}
      </button>

      <button
        type="button"
        onClick={onAskBot}
        className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#E9F1EB] dark:bg-[#17281F] text-[#143628] dark:text-[#7CD09E] hover:bg-[#DCE9DF] dark:hover:bg-[#1F3529] cursor-pointer"
      >
        <MessageSquare className="w-4 h-4" />
        {t('askAgroBot')}
      </button>
    </div>
  );
}
