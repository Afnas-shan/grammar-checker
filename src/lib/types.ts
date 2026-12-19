export interface WritingGoals {
  audience: string;
  formality: string;
  domain: string;
}

export interface Issue {
  original: string;
  replacement: string;
  category: string;
  explanation: string;
}

export interface Scores {
  overall: number;
  correctness: number;
  clarity: number;
  engagement: number;
  delivery: number;
}

export interface Rewrites {
  formal: string;
  friendly: string;
  concise: string;
}

/** Detected kind of writing; adapts strictness in basic + AI checks. */
export type WritingContext =
  | "Email"
  | "Formal"
  | "Casual"
  | "Technical"
  | "Social";

export interface CheckResult {
  correctedText: string;
  tone: string;
  scores: Scores;
  issues: Issue[];
  rewrites: Rewrites;
  /** "basic" = free on-device check, "ai" = BYOK model. Older saves: AI. */
  source?: "basic" | "ai";
  context?: WritingContext;
}

export interface SavedCheck {
  id: string;
  createdAt: number;
  text: string;
  goals: WritingGoals;
  result: CheckResult;
}

export interface EmailResult {
  subject: string;
  alternativeSubjects: string[];
  body: string;
}

export interface SavedEmail {
  id: string;
  createdAt: number;
  emailType: string;
  tone: string;
  to: string;
  idea: string;
  result: EmailResult;
}

export interface DetectSignal {
  name: string;
  leans: string; // "AI" | "Human" | "Neutral"
  observation: string;
}

export interface DetectParagraph {
  index: number;
  aiProbability: number;
  note: string;
}

export interface DetectResult {
  aiProbability: number; // 0-100, an estimate only — never proof
  verdict: string; // "Likely human" | "Mixed / not sure" | "Likely AI"
  confidence: string; // "Low" | "Medium" | "High"
  summary: string;
  signals: DetectSignal[];
  paragraphs: DetectParagraph[];
}

export interface SavedDetect {
  id: string;
  createdAt: number;
  text: string;
  result: DetectResult;
}

export interface DefinitionResult {
  word: string;
  partOfSpeech: string;
  definition: string;
  synonyms: string[];
  example: string;
}

export interface TextStats {
  words: number;
  sentences: number;
  characters: number;
  readingTimeSeconds: number;
  readability: number | null;
  readabilityLabel: string;
}

export interface ModelInfo {
  id: string;
  name: string;
  free: boolean;
  contextLength: number | null;
}

export interface AiSettings {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export interface RewriteResult {
  resultText: string;
  mode: string;
}

export interface TranslateResult {
  resultText: string;
  detectedLanguage: string;
  targetLanguage: string;
}

export interface SavedScan {
  id: string;
  createdAt: number;
  text: string;
  /** Small compressed JPEG data URL, for the All Scans list. */
  thumbnail: string;
  mode: "exact" | "clean";
  /** Which Scan engine read it. Older saved scans have no kind = printed. */
  kind?: "printed" | "handwriting";
}

export interface SavedRewrite {
  id: string;
  createdAt: number;
  kind: "rewrite" | "translate";
  text: string;
  /** Rewrite mode (e.g. "Friendly") or "→ Arabic" for translations. */
  label: string;
  resultText: string;
  detectedLanguage?: string;
}
