export type IdeaConstraints = {
  budget: string;
  timeline: string;
  teamSize: string;
};

export type AIProvider = "openai" | "anthropic" | "gemini" | "local";

export type AIRuntimeConfig = {
  mode: "api" | "local";
  provider: AIProvider;
  model: string;
  apiKey: string;
  baseUrl: string;
};

export type ValidateAIConfigResponse = {
  ok: boolean;
  provider: AIProvider;
  model: string;
  message: string;
  code?: "invalid_key" | "quota_exceeded" | "unreachable" | "missing_model";
};

export type AnalyzeIdeaRequest = {
  ideaTitle: string;
  ideaDescription: string;
  targetUser: string;
  problem: string;
  monetization: string;
  brutalMode: boolean;
  constraints: IdeaConstraints;
};

export type SaturationLevel = "Low" | "Medium" | "High";

export type Verdict = "Weak Idea" | "Average Idea" | "Strong Idea";

export type AnalyzeIdeaResponse = {
  summary: string;
  assumptions: string[];
  competitors: string[];
  saturation: SaturationLevel;
  risks: string[];
  improvements: string[];
  refinementStrategy: string[];
  scores: {
    problem: number;
    demand: number;
    differentiation: number;
    monetization: number;
  };
  verdict: Verdict;
  reasoning: string;
  nextDecision: string;
};

export type RefinementOption =
  | "narrow_icp"
  | "increase_pain"
  | "reduce_scope"
  | "change_monetization";

export type PivotMode = "preserve" | "pivot";

export type RefineIdeaRequest = {
  currentIdea: AnalyzeIdeaRequest;
  latestAnalysis: AnalyzeIdeaResponse;
  selectedStrategies: RefinementOption[];
  pivotMode: PivotMode;
};

export type RefineIdeaResponse = {
  refinedIdea: AnalyzeIdeaRequest;
  changeSummary: string[];
  rationale: string;
};

export type FollowUpTurn = {
  question: string;
  answer: string;
  versionNumber: number;
  createdAt: string;
};

export type FollowUpRequest = {
  idea: AnalyzeIdeaRequest;
  originalIdea: AnalyzeIdeaRequest;
  analysis: AnalyzeIdeaResponse;
  versions: IdeaVersion[];
  history: FollowUpTurn[];
  question: string;
};

export type FollowUpResponse = {
  answer: string;
};

export type IdeaVersion = {
  versionNumber: number;
  content: AnalyzeIdeaRequest;
  analysis: AnalyzeIdeaResponse;
  changeSummary: string[];
  rationale: string;
  createdAt: string;
};

export type IdeaWorkspace = {
  id: string;
  originalIdea: AnalyzeIdeaRequest;
  preserveCoreIdea: boolean;
  versions: IdeaVersion[];
  followUps: FollowUpTurn[];
  createdAt: string;
  updatedAt: string;
};

function requireText(value: unknown, label: string, required = true) {
  if (typeof value !== "string") {
    if (required) {
      throw new Error(`${label} is required.`);
    }

    return "";
  }

  const trimmed = value.trim();

  if (required && !trimmed) {
    throw new Error(`${label} is required.`);
  }

  return trimmed;
}

function parseConstraints(value: unknown): IdeaConstraints {
  if (!value || typeof value !== "object") {
    return {
      budget: "",
      timeline: "",
      teamSize: "",
    };
  }

  const body = value as Record<string, unknown>;

  return {
    budget: requireText(body.budget, "Budget", false),
    timeline: requireText(body.timeline, "Timeline", false),
    teamSize: requireText(body.teamSize, "Team Size", false),
  };
}

export function parseAIRuntimeConfig(value: unknown): AIRuntimeConfig {
  if (!value || typeof value !== "object") {
    throw new Error("Invalid AI config.");
  }

  const body = value as Record<string, unknown>;
  const provider = parseAIProvider(body.provider);
  const mode = body.mode === "local" ? "local" : "api";

  return {
    mode,
    provider,
    model: requireText(body.model, "Model"),
    apiKey: requireText(body.apiKey, "API key", false),
    baseUrl: requireText(body.baseUrl, "Base URL", false),
  };
}

export function parseAnalyzeIdeaRequest(value: unknown): AnalyzeIdeaRequest {
  if (!value || typeof value !== "object") {
    throw new Error("Invalid request body.");
  }

  const body = value as Record<string, unknown>;

  return {
    ideaTitle: requireText(body.ideaTitle, "Idea Title"),
    ideaDescription: requireText(body.ideaDescription, "Idea Description"),
    targetUser: requireText(body.targetUser, "Target User"),
    problem: requireText(body.problem, "Problem Being Solved"),
    monetization: requireText(body.monetization, "Monetization Plan", false),
    brutalMode: Boolean(body.brutalMode),
    constraints: parseConstraints(body.constraints),
  };
}

export function parseRefineIdeaRequest(value: unknown): RefineIdeaRequest {
  if (!value || typeof value !== "object") {
    throw new Error("Invalid request body.");
  }

  const body = value as Record<string, unknown>;
  const strategies = parseRefinementOptions(body.selectedStrategies);
  const pivotMode = parsePivotMode(body.pivotMode);

  return {
    currentIdea: parseAnalyzeIdeaRequest(body.currentIdea),
    latestAnalysis: parseAnalyzeIdeaResponse(body.latestAnalysis),
    selectedStrategies: strategies,
    pivotMode,
  };
}

export function parseFollowUpRequest(value: unknown): FollowUpRequest {
  if (!value || typeof value !== "object") {
    throw new Error("Invalid request body.");
  }

  const body = value as Record<string, unknown>;

  return {
    idea: parseAnalyzeIdeaRequest(body.idea),
    originalIdea: parseAnalyzeIdeaRequest(body.originalIdea),
    analysis: parseAnalyzeIdeaResponse(body.analysis),
    versions: parseIdeaVersions(body.versions),
    history: parseFollowUpHistory(body.history),
    question: requireText(body.question, "Follow-up question"),
  };
}

export function parseAnalyzeIdeaResponse(value: unknown): AnalyzeIdeaResponse {
  if (!value || typeof value !== "object") {
    throw new Error("Invalid analysis payload.");
  }

  const body = value as Record<string, unknown>;
  const scores = (body.scores ?? {}) as Record<string, unknown>;

  return {
    summary: requireText(body.summary, "Summary"),
    assumptions: parseStringArray(body.assumptions),
    competitors: parseStringArray(body.competitors),
    saturation: parseSaturation(body.saturation),
    risks: parseStringArray(body.risks),
    improvements: parseStringArray(body.improvements),
    refinementStrategy: parseStringArray(body.refinementStrategy),
    scores: {
      problem: parseScore(scores.problem),
      demand: parseScore(scores.demand),
      differentiation: parseScore(scores.differentiation),
      monetization: parseScore(scores.monetization),
    },
    verdict: parseVerdict(body.verdict),
    reasoning: requireText(body.reasoning, "Reasoning"),
    nextDecision: requireText(body.nextDecision, "Next decision"),
  };
}

function parseStringArray(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => requireText(item, "List item", false))
    .filter(Boolean);
}

function parseSaturation(value: unknown): SaturationLevel {
  if (value === "Low" || value === "Medium" || value === "High") {
    return value;
  }

  return "Medium";
}

function parseVerdict(value: unknown): Verdict {
  if (
    value === "Weak Idea" ||
    value === "Average Idea" ||
    value === "Strong Idea"
  ) {
    return value;
  }

  return "Average Idea";
}

function parseScore(value: unknown) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return 0;
  }

  return value;
}

function parseRefinementOptions(value: unknown): RefinementOption[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter(
    (item): item is RefinementOption =>
      item === "narrow_icp" ||
      item === "increase_pain" ||
      item === "reduce_scope" ||
      item === "change_monetization",
  );
}

function parseAIProvider(value: unknown): AIProvider {
  if (
    value === "openai" ||
    value === "anthropic" ||
    value === "gemini" ||
    value === "local"
  ) {
    return value;
  }

  throw new Error("Invalid AI provider.");
}

function parsePivotMode(value: unknown): PivotMode {
  return value === "pivot" ? "pivot" : "preserve";
}

function parseFollowUpHistory(value: unknown): FollowUpTurn[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((item) => {
    if (!item || typeof item !== "object") {
      throw new Error("Invalid follow-up history item.");
    }

    const turn = item as Record<string, unknown>;

    return {
      question: requireText(turn.question, "Follow-up history question"),
      answer: requireText(turn.answer, "Follow-up history answer"),
      versionNumber:
        typeof turn.versionNumber === "number" && !Number.isNaN(turn.versionNumber)
          ? turn.versionNumber
          : 1,
      createdAt: requireText(turn.createdAt, "Follow-up history createdAt", false),
    };
  });
}

function parseIdeaVersions(value: unknown): IdeaVersion[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((item) => {
    if (!item || typeof item !== "object") {
      throw new Error("Invalid idea version item.");
    }

    const version = item as Record<string, unknown>;

    return {
      versionNumber:
        typeof version.versionNumber === "number" &&
        !Number.isNaN(version.versionNumber)
          ? version.versionNumber
          : 1,
      content: parseAnalyzeIdeaRequest(version.content),
      analysis: parseAnalyzeIdeaResponse(version.analysis),
      changeSummary: parseStringArray(version.changeSummary),
      rationale: requireText(version.rationale, "Version rationale", false),
      createdAt: requireText(version.createdAt, "Version createdAt", false),
    };
  });
}
