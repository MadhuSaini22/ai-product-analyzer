import "server-only";

import { createCompletion } from "@/lib/ai/providers";
import type {
  AIRuntimeConfig,
  AnalyzeIdeaRequest,
  AnalyzeIdeaResponse,
  FollowUpResponse,
  FollowUpTurn,
  IdeaVersion,
  RefineIdeaResponse,
  RefinementOption,
  SaturationLevel,
  Verdict,
} from "@/lib/ai/types";

type AnalyzeIdeaModelResult = {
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

type RefineIdeaModelResult = {
  refinedIdea: AnalyzeIdeaRequest;
  changeSummary: string[];
  rationale: string;
};

const baseSystemPrompt =
  "You are a brutally honest startup investor and product strategist. You reject weak ideas. You prioritize real market demand, differentiation, execution feasibility, and practical iteration. Avoid generic advice.";

function getSystemPrompt(brutalMode: boolean) {
  if (!brutalMode) {
    return `${baseSystemPrompt} Stay direct, grounded, and constructive.`;
  }

  return `${baseSystemPrompt} Increase harshness. Be more critical. Call out unrealistic assumptions immediately and do not soften weak conclusions.`;
}

function getIdeaContext(input: AnalyzeIdeaRequest) {
  return JSON.stringify(
    {
      ideaTitle: input.ideaTitle,
      ideaDescription: input.ideaDescription,
      targetUser: input.targetUser,
      problem: input.problem,
      monetization: input.monetization || "Not provided",
      brutalMode: input.brutalMode,
      constraints: {
        budget: input.constraints.budget || "Not provided",
        timeline: input.constraints.timeline || "Not provided",
        teamSize: input.constraints.teamSize || "Not provided",
      },
    },
    null,
    2,
  );
}

function extractJson(rawText: string) {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```json\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;

  try {
    return JSON.parse(candidate) as unknown;
  } catch {
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");

    if (start === -1 || end === -1 || end <= start) {
      throw new Error("The AI response was not valid JSON.");
    }

    return JSON.parse(candidate.slice(start, end + 1)) as unknown;
  }
}

function extractPlainText(rawText: string) {
  const trimmed = rawText.trim();

  if (!trimmed) {
    throw new Error("The AI response was empty.");
  }

  const fencedMatch =
    trimmed.match(/```(?:json|markdown|md|text)?\s*([\s\S]*?)```/i);
  const unfenced = fencedMatch ? fencedMatch[1].trim() : trimmed;

  try {
    const parsed = extractJson(unfenced) as { answer?: unknown };

    if (typeof parsed.answer === "string" && parsed.answer.trim()) {
      return parsed.answer.trim();
    }
  } catch {
    // Plain text is acceptable for follow-ups.
  }

  return unfenced;
}

function normalizeStringArray(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizeScore(value: unknown) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return 0;
  }

  return Math.max(0, Math.min(10, Math.round(value)));
}

function normalizeConstraints(value: unknown) {
  if (!value || typeof value !== "object") {
    return {
      budget: "",
      timeline: "",
      teamSize: "",
    };
  }

  const body = value as Record<string, unknown>;

  return {
    budget: typeof body.budget === "string" ? body.budget.trim() : "",
    timeline: typeof body.timeline === "string" ? body.timeline.trim() : "",
    teamSize: typeof body.teamSize === "string" ? body.teamSize.trim() : "",
  };
}

async function runStructuredPrompt<T>(
  runtimeConfig: AIRuntimeConfig,
  input: AnalyzeIdeaRequest,
  instruction: string,
  expectedShape: string,
  maxTokens: number,
) {
  const text = await createCompletion(
    runtimeConfig,
    [
      {
        role: "system",
        content: getSystemPrompt(input.brutalMode),
      },
      {
        role: "user",
        content: `${instruction}\n\nReturn raw JSON only.\nExpected JSON shape:\n${expectedShape}`,
      },
    ],
    { maxTokens },
  );

  return extractJson(text) as T;
}

function getStrategyLabels(strategies: RefinementOption[]) {
  const labels: Record<RefinementOption, string> = {
    narrow_icp: "Narrow ICP",
    increase_pain: "Increase pain intensity",
    reduce_scope: "Reduce scope",
    change_monetization: "Change monetization",
  };

  return strategies.map((strategy) => labels[strategy]);
}

export async function analyzeIdea(
  runtimeConfig: AIRuntimeConfig,
  input: AnalyzeIdeaRequest,
): Promise<AnalyzeIdeaResponse> {
  const ideaContext = getIdeaContext(input);

  const analysis = await runStructuredPrompt<AnalyzeIdeaModelResult>(
    runtimeConfig,
    input,
    `Analyze this product idea in one structured pass.

Idea:
${ideaContext}

Tasks:
- Summarize the idea in 2-3 sentences.
- Extract the most important assumptions the founder is making.
- Identify likely direct or adjacent competitors.
- Assess category saturation as one of: Low, Medium, High.
- Explain why this idea may fail.
- Call out hidden assumptions and execution risks.
- Suggest concrete improvements.
- Add a "refinementStrategy" list with actionable next moves such as narrowing ICP, increasing pain intensity, reducing scope, or changing monetization.
- Score problem clarity, market demand, differentiation, and monetization from 0 to 10.
- Choose exactly one verdict: Weak Idea, Average Idea, Strong Idea.
- Add "nextDecision" with one blunt next move for the founder.
- Respect the provided constraints and judge whether the idea is realistic under them.
- Be concrete and skeptical.`,
    `{
  "summary": "string",
  "assumptions": ["string"],
  "competitors": ["string"],
  "saturation": "Low | Medium | High",
  "risks": ["string"],
  "improvements": ["string"],
  "refinementStrategy": ["string"],
  "scores": {
    "problem": 0,
    "demand": 0,
    "differentiation": 0,
    "monetization": 0
  },
  "verdict": "Weak Idea | Average Idea | Strong Idea",
  "reasoning": "string",
  "nextDecision": "string"
}`,
    1200,
  );

  const saturation =
    analysis.saturation === "Low" ||
    analysis.saturation === "Medium" ||
    analysis.saturation === "High"
      ? analysis.saturation
      : "Medium";

  const verdict =
    analysis.verdict === "Weak Idea" ||
    analysis.verdict === "Average Idea" ||
    analysis.verdict === "Strong Idea"
      ? analysis.verdict
      : "Average Idea";

  return {
    summary: analysis.summary?.trim() || "No summary returned.",
    assumptions: normalizeStringArray(analysis.assumptions),
    competitors: normalizeStringArray(analysis.competitors),
    saturation,
    risks: normalizeStringArray(analysis.risks),
    improvements: normalizeStringArray(analysis.improvements),
    refinementStrategy: normalizeStringArray(analysis.refinementStrategy),
    scores: {
      problem: normalizeScore(analysis.scores?.problem),
      demand: normalizeScore(analysis.scores?.demand),
      differentiation: normalizeScore(analysis.scores?.differentiation),
      monetization: normalizeScore(analysis.scores?.monetization),
    },
    verdict,
    reasoning: analysis.reasoning?.trim() || "No reasoning returned.",
    nextDecision: analysis.nextDecision?.trim() || "Clarify the wedge before building anything.",
  };
}

export async function refineIdea(input: {
  runtimeConfig: AIRuntimeConfig;
  currentIdea: AnalyzeIdeaRequest;
  latestAnalysis: AnalyzeIdeaResponse;
  selectedStrategies: RefinementOption[];
  pivotMode: "preserve" | "pivot";
}): Promise<RefineIdeaResponse> {
  const strategyLabels = getStrategyLabels(input.selectedStrategies);
  const strategiesText =
    strategyLabels.length > 0
      ? strategyLabels.join(", ")
      : "Use the analysis to choose the best refinement strategy.";

  const payload = await runStructuredPrompt<RefineIdeaModelResult>(
    input.runtimeConfig,
    input.currentIdea,
    `You are generating a stronger version of the idea.

Current idea:
${getIdeaContext(input.currentIdea)}

Latest analysis:
${JSON.stringify(input.latestAnalysis, null, 2)}

Refinement mode:
${input.pivotMode === "preserve" ? "Preserve core idea. Only refine scope, ICP, positioning, packaging, and monetization." : "Aggressive pivot allowed. You may change ICP, problem, or product shape if that creates a more viable business."}

Selected refinement strategies:
${strategiesText}

Tasks:
- Produce a sharper V2 idea that is more viable than the current one.
- Keep it realistic under the given budget, timeline, and team-size constraints.
- Make the wedge specific and measurable.
- Return a full refined idea payload.
- Add a short "changeSummary" list describing what changed.
- Add "rationale" explaining why the new version is stronger.`,
    `{
  "refinedIdea": {
    "ideaTitle": "string",
    "ideaDescription": "string",
    "targetUser": "string",
    "problem": "string",
    "monetization": "string",
    "brutalMode": true,
    "constraints": {
      "budget": "string",
      "timeline": "string",
      "teamSize": "string"
    }
  },
  "changeSummary": ["string"],
  "rationale": "string"
}`,
    900,
  );

  const refinedIdea =
    payload.refinedIdea && typeof payload.refinedIdea === "object"
      ? (payload.refinedIdea as AnalyzeIdeaRequest)
      : input.currentIdea;

  return {
    refinedIdea: {
      ideaTitle:
        typeof refinedIdea.ideaTitle === "string" && refinedIdea.ideaTitle.trim()
          ? refinedIdea.ideaTitle.trim()
          : input.currentIdea.ideaTitle,
      ideaDescription:
        typeof refinedIdea.ideaDescription === "string" &&
        refinedIdea.ideaDescription.trim()
          ? refinedIdea.ideaDescription.trim()
          : input.currentIdea.ideaDescription,
      targetUser:
        typeof refinedIdea.targetUser === "string" && refinedIdea.targetUser.trim()
          ? refinedIdea.targetUser.trim()
          : input.currentIdea.targetUser,
      problem:
        typeof refinedIdea.problem === "string" && refinedIdea.problem.trim()
          ? refinedIdea.problem.trim()
          : input.currentIdea.problem,
      monetization:
        typeof refinedIdea.monetization === "string"
          ? refinedIdea.monetization.trim()
          : input.currentIdea.monetization,
      brutalMode: input.currentIdea.brutalMode,
      constraints: normalizeConstraints(
        refinedIdea.constraints ?? input.currentIdea.constraints,
      ),
    },
    changeSummary: normalizeStringArray(payload.changeSummary),
    rationale:
      typeof payload.rationale === "string" && payload.rationale.trim()
        ? payload.rationale.trim()
        : "The refined version tightens the wedge and aligns the idea with execution reality.",
  };
}

function summarizeVersions(versions: IdeaVersion[]) {
  return versions.map((version) => ({
    versionNumber: version.versionNumber,
    title: version.content.ideaTitle,
    targetUser: version.content.targetUser,
    verdict: version.analysis.verdict,
    scores: version.analysis.scores,
    createdAt: version.createdAt,
  }));
}

export async function answerFollowUpQuestion(input: {
  runtimeConfig: AIRuntimeConfig;
  idea: AnalyzeIdeaRequest;
  originalIdea: AnalyzeIdeaRequest;
  analysis: AnalyzeIdeaResponse;
  versions: IdeaVersion[];
  history: FollowUpTurn[];
  question: string;
}): Promise<FollowUpResponse> {
  const recentHistory = input.history.slice(-8);
  const recentVersions = summarizeVersions(input.versions).slice(-5);

  const text = await createCompletion(
    input.runtimeConfig,
    [
      {
        role: "system",
        content: `${getSystemPrompt(
          input.idea.brutalMode,
        )} You are answering a follow-up question inside an idea-evolution workspace. Use the original idea, latest version, version history, prior analysis, and scores. Be concise and practical. Prefer one short paragraph or compact bullets. Do not output code fences or chain-of-thought.`,
      },
      {
        role: "user",
        content: `Original idea:
${getIdeaContext(input.originalIdea)}

Latest idea version:
${getIdeaContext(input.idea)}

Latest analysis:
${JSON.stringify(input.analysis, null, 2)}

Version history summary:
${JSON.stringify(recentVersions, null, 2)}

Recent follow-up history:
${JSON.stringify(recentHistory, null, 2)}

Follow-up question:
${input.question}`,
      },
    ],
    { maxTokens: 260 },
  );

  return {
    answer: extractPlainText(text),
  };
}
