export type Language = 'en' | 'am' | 'om' | 'aa';

export type AppView =
  | 'home'
  | 'detect'
  | 'weeds'
  | 'doctor'
  | 'guide'
  | 'weather'
  | 'about'
  | 'contact'
  | 'profile'
  | 'admin';

export type CropCategory = 'cereal' | 'legume' | 'vegetable' | 'fruit' | 'cash' | 'other';

export interface LocalizedNames {
  en: string;
  am?: string;
  om?: string;
  aa?: string;
}

export interface CropRecord {
  id: string;
  name: string;
  localizedNames?: LocalizedNames;
  scientificName: string;
  category: CropCategory;
  description: string;
  imageUrl?: string;
  isCustom?: boolean;
}

export interface DiseaseCatalogRecord {
  id: string;
  name: string;
  scientificName: string;
  cropCategory: string;
  category: 'fungal' | 'bacterial' | 'viral' | 'pest' | 'environmental';
  symptoms: string;
  management: string;
  imageUrl?: string;
}

export interface WeedCatalogRecord {
  id: string;
  commonName: string;
  scientificName: string;
  family: string;
  category: 'grasses' | 'broadleaf' | 'sedges' | 'parasitic' | 'invasive';
  invasive: boolean;
  description: string;
  controlSummary: string;
  imageUrl?: string;
}

export interface KnowledgeArticle {
  id: string;
  title: string;
  category: string;
  summary: string;
  explanation: string;
  causes: string;
  symptoms: string;
  prevention: string;
  practices: string;
  referenceUrl?: string;
  imageUrl?: string;
}

export interface TrustedSource {
  id: string;
  name: string;
  url: string;
  region?: string;
  category?: string;
}

export interface TranslationOverride {
  id: string;
  key: string;
  en?: string;
  am?: string;
  om?: string;
  aa?: string;
}

export interface FollowUpQuestion {
  id: string;
  question: string;
  whyItMatters: string;
}

export interface DiseaseAnalysisResult {
  isRecognizablePlant: boolean;
  imageQualitySufficient: boolean;
  qualityFeedback: string;
  healthStatus: 'healthy' | 'diseased' | 'uncertain';
  certaintyLevel: 'likely' | 'possible' | 'uncertain';
  diseaseName: string;
  diseaseCategory: string;
  scientificName: string;
  affectedPlantPart: string;
  confidencePercent: number;
  severity: 'none' | 'low' | 'moderate' | 'high' | 'uncertain';
  simpleExplanation: string;
  visibleSymptoms: string[];
  possibleCauses: string[];
  alternativeDiagnoses: Array<{ name: string; likelihoodNote: string }>;
  immediateActions: string[];
  agriculturalManagement: string[];
  biologicalControl: string[];
  chemicalTreatmentGuidance: string;
  prevention: string[];
  requiresExpertInspection: boolean;
  expertInspectionReason?: string;
  followUpQuestions: FollowUpQuestion[];
  analyzedAt?: string;
  cropName?: string;
}

export interface ReassessmentResult {
  refinedSummary: string;
  mostConsistentCauses: Array<{ cause: string; evidence: string }>;
  lessLikelyCauses: Array<{ cause: string; reason: string }>;
  additionalInfoNeeded: string[];
  nextInvestigations: string[];
  updatedImmediateActions: string[];
  updatedPrevention: string[];
  recommendLabOrExpert: boolean;
}

export interface WeedAnalysisResult {
  isRecognizablePlant: boolean;
  imageQualitySufficient: boolean;
  qualityFeedback: string;
  certaintyLevel: 'likely' | 'possible' | 'uncertain';
  confidencePercent: number;
  commonName: string;
  scientificName: string;
  weedFamily: string;
  weedCategory: 'grasses' | 'broadleaf' | 'sedges' | 'parasitic' | 'invasive' | 'uncertain';
  description: string;
  distinguishingCharacteristics: string[];
  commonCropsAndEnvironments: string[];
  isPotentiallyInvasive: boolean;
  invasivenessNote: string;
  competitionMechanism: string;
  yieldImpact: string;
  similarSpecies: string[];
  mechanicalControl: string[];
  culturalControl: string[];
  biologicalControl: string[];
  integratedManagement: string[];
  analyzedAt?: string;
}

export interface HealthCheckResult {
  primaryCategory: string;
  certaintyLevel: 'likely' | 'possible' | 'uncertain';
  problemTitle: string;
  summary: string;
  symptomsObserved: string[];
  possibleCauses: string[];
  requiresSoilOrLabTest: boolean;
  labTestRecommendation: string;
  howToInvestigateFurther: string[];
  practicalSolutions: string[];
  prevention: string[];
  riskFactors: Array<{ factor: string; level: 'low' | 'moderate' | 'high' | 'unknown'; note: string }>;
  analyzedAt?: string;
  cropName?: string;
}

export interface GroundingResult {
  summary: string;
  sources: Array<{ url: string; title: string }>;
  googleImagesUrl?: string;
  googleSearchUrl?: string;
  note: string;
}

export interface SavedAnalysis {
  id: string;
  ownerId: string;
  type: 'disease' | 'weed' | 'health_check';
  cropName: string;
  title: string;
  scientificName?: string;
  certaintyLevel: 'likely' | 'possible' | 'uncertain';
  severity?: string;
  confidencePercent?: number;
  language: Language;
  summary: string;
  recommendations: string[];
  locationName?: string;
  isSample?: boolean;
  createdAt?: { seconds?: number; toDate?: () => Date } | string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email?: string;
  farmName?: string;
  region?: string;
  farmSizeHectares?: number;
  preferredLanguage: Language;
  selectedCrops?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ContactMessageRecord {
  id: string;
  name: string;
  email: string;
  region?: string;
  message: string;
  language: Language;
  createdAt?: { toDate?: () => Date } | string;
}

export interface WeatherData {
  source: string;
  disclaimer: string;
  timezone: string;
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
  riskNotes: Array<{ title: string; level: 'low' | 'moderate' | 'high'; detail: string }>;
}

export interface ImagePayload {
  base64Data: string;
  mimeType: string;
  previewUrl: string;
  sizeKB: number;
  fileName: string;
}
