
export interface RubricReport {
  overallRead: string;
  overallConfidence: "High" | "Moderate" | "Low" | "Insufficient";
  insights: { priority: string; insight: string; score: string; confidence: string; why: string }[];
  dynamics: {
    reciprocity: string;
    selfDisclosure: string;
    emotionalResponsiveness: string;
    humor: string;
    disagreement: string;
  };
  compatibility: { domain: string; userEvidence: string; fit: string }[];
  riskFlags: { flag: string; evidence: string; interpretation: string; confidence: string }[];
  positiveSignals: { signal: string; evidence: string; confidence: string }[];
  suggestedQuestions: { question: string; why: string }[];
  limits: string;
}

export interface FlagsReport {
  overallSnapshot: string;
  greenSignals: { signal: string; evidence: string }[];
  redFlags: FlagItem[];
  yellowFlags: FlagItem[];
  doNotOverread: string[];
  clarifyingQuestions: string[];
  nextStepGuidance: string;
}

export interface FlagItem {
  flag: string;
  evidence: string;
  interpretation: string;
  severity: number;
  confidence: number;
  alternativeExplanations: string[];
}
