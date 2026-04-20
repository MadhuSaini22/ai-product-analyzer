"use client";

import { FormEvent, useEffect, useState } from "react";
import type {
  AIRuntimeConfig,
  AIProvider,
  AnalyzeIdeaRequest,
  AnalyzeIdeaResponse,
  FollowUpResponse,
  FollowUpTurn,
  IdeaWorkspace,
  IdeaVersion,
  PivotMode,
  RefineIdeaResponse,
  RefinementOption,
  ValidateAIConfigResponse,
  Verdict,
} from "@/lib/ai/types";

const STORAGE_KEY = "ai-product-thinker-v3";
const DEFAULT_OLLAMA_URL = "http://127.0.0.1:11434";

const defaultApiModels: Record<Exclude<AIProvider, "local">, string> = {
  openai: "gpt-4.1-mini",
  anthropic: "claude-sonnet-4-20250514",
  gemini: "gemini-2.5-flash",
};

const fallbackLocalModels = ["qwen3.5:9b", "gemma4:e4b", "mistral", "llama3.1"];

const initialAIConfig: AIRuntimeConfig = {
  mode: "local",
  provider: "local",
  model: "qwen3.5:9b",
  apiKey: "",
  baseUrl: DEFAULT_OLLAMA_URL,
};

const initialForm: AnalyzeIdeaRequest = {
  ideaTitle: "",
  ideaDescription: "",
  targetUser: "",
  problem: "",
  monetization: "",
  brutalMode: true,
  constraints: {
    budget: "",
    timeline: "",
    teamSize: "",
  },
};

const strategyOptions: Array<{ id: RefinementOption; label: string }> = [
  { id: "narrow_icp", label: "Narrow ICP" },
  { id: "increase_pain", label: "Increase pain intensity" },
  { id: "reduce_scope", label: "Reduce scope" },
  { id: "change_monetization", label: "Change monetization" },
];

const followUpPresets = [
  "Make this more defensible",
  "Reduce execution complexity",
  "Improve monetization",
  "Find a sharper niche",
];

const verdictStyles: Record<
  Verdict,
  { badge: string; panel: string; dot: string }
> = {
  "Weak Idea": {
    badge: "bg-[color:rgba(158,43,37,0.12)] text-[var(--danger)]",
    panel: "border-[color:rgba(158,43,37,0.18)]",
    dot: "bg-[var(--danger)]",
  },
  "Average Idea": {
    badge: "bg-[color:rgba(161,90,20,0.12)] text-[var(--warning)]",
    panel: "border-[color:rgba(161,90,20,0.18)]",
    dot: "bg-[var(--warning)]",
  },
  "Strong Idea": {
    badge: "bg-[color:rgba(27,127,91,0.12)] text-[var(--success)]",
    panel: "border-[color:rgba(27,127,91,0.18)]",
    dot: "bg-[var(--success)]",
  },
};

type PersistedState = {
  draft: AnalyzeIdeaRequest;
  workspace: IdeaWorkspace | null;
  selectedStrategies: RefinementOption[];
  pivotMode: PivotMode;
  aiConfig: AIRuntimeConfig;
  setupComplete: boolean;
};

export function IdeaAnalyzer({
  isHostedDeployment = false,
}: {
  isHostedDeployment?: boolean;
}) {
  const [form, setForm] = useState(initialForm);
  const [workspace, setWorkspace] = useState<IdeaWorkspace | null>(null);
  const [selectedStrategies, setSelectedStrategies] = useState<
    RefinementOption[]
  >(["narrow_icp", "reduce_scope"]);
  const [pivotMode, setPivotMode] = useState<PivotMode>("preserve");
  const [followUpQuestion, setFollowUpQuestion] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [followUpError, setFollowUpError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isRefining, setIsRefining] = useState(false);
  const [isFollowUpLoading, setIsFollowUpLoading] = useState(false);
  const [hasHydrated, setHasHydrated] = useState(false);

  const [aiConfig, setAiConfig] = useState<AIRuntimeConfig>(initialAIConfig);
  const [setupComplete, setSetupComplete] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [setupMessage, setSetupMessage] = useState<string | null>(null);
  const [isValidatingSetup, setIsValidatingSetup] = useState(false);
  const [localModels, setLocalModels] = useState<string[]>(fallbackLocalModels);

  const latestVersion =
    workspace && workspace.versions.length > 0
      ? workspace.versions[workspace.versions.length - 1]
      : null;
  const latestAnalysis = latestVersion?.analysis ?? null;
  const verdictStyle =
    latestAnalysis ? verdictStyles[latestAnalysis.verdict] : null;

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);

      if (raw) {
        const parsed = JSON.parse(raw) as PersistedState;

        if (parsed.draft) {
          setForm(parsed.draft);
        }

        if (parsed.workspace) {
          setWorkspace(parsed.workspace);
        }

        if (parsed.selectedStrategies?.length) {
          setSelectedStrategies(parsed.selectedStrategies);
        }

        if (parsed.pivotMode === "pivot" || parsed.pivotMode === "preserve") {
          setPivotMode(parsed.pivotMode);
        }

        if (parsed.aiConfig) {
          setAiConfig(parsed.aiConfig);
        }

        if (typeof parsed.setupComplete === "boolean") {
          setSetupComplete(parsed.setupComplete);
        }
      }
    } catch {
      // Ignore broken localStorage payloads.
    } finally {
      setHasHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hasHydrated) {
      return;
    }

    const payload: PersistedState = {
      draft: form,
      workspace,
      selectedStrategies,
      pivotMode,
      aiConfig,
      setupComplete,
    };

    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }, [
    form,
    workspace,
    selectedStrategies,
    pivotMode,
    aiConfig,
    setupComplete,
    hasHydrated,
  ]);

  useEffect(() => {
    if (setupComplete || aiConfig.mode !== "local" || isHostedDeployment) {
      return;
    }

    let isMounted = true;

    fetch("/api/ai-setup/local-models")
      .then(async (response) => {
        const data = (await response.json()) as {
          models?: string[];
          error?: string;
        };

        if (!isMounted) {
          return;
        }

        const models = data.models;

        if (response.ok && models && models.length > 0) {
          setLocalModels(models);

          if (!models.includes(aiConfig.model)) {
            setAiConfig((current) => ({
              ...current,
              model: models[0],
            }));
          }
        }
      })
      .catch(() => {
        if (isMounted) {
          setLocalModels(fallbackLocalModels);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [aiConfig.mode, aiConfig.model, setupComplete, isHostedDeployment]);

  useEffect(() => {
    if (!hasHydrated || !isHostedDeployment || aiConfig.mode !== "local") {
      return;
    }

    setAiConfig((current) => ({
      ...current,
      mode: "api",
      provider: "openai",
      model: defaultApiModels.openai,
      apiKey: "",
    }));
    setSetupComplete(false);
    setSetupMessage(null);
    setSetupError(
      "Local Ollama mode is available only when you run the app locally or self-host it near your Ollama instance. This hosted version uses API providers only.",
    );
  }, [aiConfig.mode, hasHydrated, isHostedDeployment]);

  async function requestAnalysis(idea: AnalyzeIdeaRequest) {
    const response = await fetch("/api/analyze-idea", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        config: aiConfig,
        idea,
      }),
    });

    const data = (await response.json()) as AnalyzeIdeaResponse | { error: string };

    if (!response.ok) {
      throw new Error("error" in data ? data.error : "Analysis failed.");
    }

    return data as AnalyzeIdeaResponse;
  }

  async function validateSetup() {
    setIsValidatingSetup(true);
    setSetupError(null);
    setSetupMessage(null);

    if (isHostedDeployment && aiConfig.mode === "local") {
      setSetupError(
        "Local Ollama mode is disabled on hosted Vercel deployments. Choose an API provider here, or run the app locally for Ollama access.",
      );
      setIsValidatingSetup(false);
      return;
    }

    if (aiConfig.mode === "api" && aiConfig.apiKey.trim().length < 12) {
      setSetupError("Enter a valid-looking API key before continuing.");
      setIsValidatingSetup(false);
      return;
    }

    try {
      const response = await fetch("/api/ai-setup/validate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          config: aiConfig,
        }),
      });

      const data = (await response.json()) as ValidateAIConfigResponse | {
        message?: string;
      };

      if (!response.ok || !("ok" in data) || !data.ok) {
        const message =
          "message" in data && data.message
            ? data.message
            : "Unable to validate AI setup.";

        setSetupError(message);
        return;
      }

      setSetupComplete(true);
      setSetupMessage(data.message);
    } catch (validationError) {
      setSetupError(
        validationError instanceof Error
          ? validationError.message
          : "Unable to validate AI setup.",
      );
    } finally {
      setIsValidatingSetup(false);
    }
  }

  function createWorkspaceId() {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
      return crypto.randomUUID();
    }

    return `idea-${Date.now()}`;
  }

  function buildVersion(
    versionNumber: number,
    content: AnalyzeIdeaRequest,
    analysis: AnalyzeIdeaResponse,
    changeSummary: string[],
    rationale: string,
  ): IdeaVersion {
    return {
      versionNumber,
      content,
      analysis,
      changeSummary,
      rationale,
      createdAt: new Date().toISOString(),
    };
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      const analysis = await requestAnalysis(form);

      setWorkspace((current) => {
        const nextVersionNumber = current ? current.versions.length + 1 : 1;
        const nextVersion = buildVersion(
          nextVersionNumber,
          form,
          analysis,
          current ? ["Manual re-analysis after editing the idea."] : ["Initial analysis."],
          current
            ? "The user updated the idea and requested another evaluation."
            : "Initial version created from the original idea.",
        );

        if (!current) {
          return {
            id: createWorkspaceId(),
            originalIdea: form,
            preserveCoreIdea: pivotMode === "preserve",
            versions: [nextVersion],
            followUps: [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
        }

        return {
          ...current,
          preserveCoreIdea: pivotMode === "preserve",
          versions: [...current.versions, nextVersion],
          updatedAt: new Date().toISOString(),
        };
      });

      setFollowUpQuestion("");
      setFollowUpError(null);
    } catch (submissionError) {
      setError(
        submissionError instanceof Error
          ? submissionError.message
          : "Something went wrong while analyzing the idea.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  async function handleRefine() {
    if (!latestVersion) {
      return;
    }

    setIsRefining(true);
    setError(null);

    try {
      const refineResponse = await fetch("/api/refine-idea", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          config: aiConfig,
          payload: {
            currentIdea: latestVersion.content,
            latestAnalysis: latestVersion.analysis,
            selectedStrategies,
            pivotMode,
          },
        }),
      });

      const refineData = (await refineResponse.json()) as
        | RefineIdeaResponse
        | { error: string };

      if (!refineResponse.ok) {
        throw new Error("error" in refineData ? refineData.error : "Refinement failed.");
      }

      const refinedIdea = (refineData as RefineIdeaResponse).refinedIdea;
      const analysis = await requestAnalysis(refinedIdea);

      setForm(refinedIdea);
      setWorkspace((current) => {
        if (!current) {
          return null;
        }

        const nextVersion = buildVersion(
          current.versions.length + 1,
          refinedIdea,
          analysis,
          (refineData as RefineIdeaResponse).changeSummary,
          (refineData as RefineIdeaResponse).rationale,
        );

        return {
          ...current,
          preserveCoreIdea: pivotMode === "preserve",
          versions: [...current.versions, nextVersion],
          updatedAt: new Date().toISOString(),
        };
      });
    } catch (submissionError) {
      setError(
        submissionError instanceof Error
          ? submissionError.message
          : "Something went wrong while generating the improved version.",
      );
    } finally {
      setIsRefining(false);
    }
  }

  async function handleFollowUpSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!workspace || !latestVersion || !followUpQuestion.trim()) {
      return;
    }

    setIsFollowUpLoading(true);
    setFollowUpError(null);

    try {
      const response = await fetch("/api/follow-up", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          config: aiConfig,
          payload: {
            idea: latestVersion.content,
            originalIdea: workspace.originalIdea,
            analysis: latestVersion.analysis,
            versions: workspace.versions,
            history: workspace.followUps,
            question: followUpQuestion.trim(),
          },
        }),
      });

      const data = (await response.json()) as FollowUpResponse | { error: string };

      if (!response.ok) {
        throw new Error("error" in data ? data.error : "Follow-up failed.");
      }

      const nextTurn: FollowUpTurn = {
        question: followUpQuestion.trim(),
        answer: (data as FollowUpResponse).answer,
        versionNumber: latestVersion.versionNumber,
        createdAt: new Date().toISOString(),
      };

      setWorkspace((current) =>
        current
          ? {
              ...current,
              followUps: [...current.followUps, nextTurn],
              updatedAt: new Date().toISOString(),
            }
          : current,
      );
      setFollowUpQuestion("");
    } catch (submissionError) {
      setFollowUpError(
        submissionError instanceof Error
          ? submissionError.message
          : "Something went wrong while answering the follow-up.",
      );
    } finally {
      setIsFollowUpLoading(false);
    }
  }

  function resetWorkspace() {
    setWorkspace(null);
    setForm(initialForm);
    setSelectedStrategies(["narrow_icp", "reduce_scope"]);
    setPivotMode("preserve");
    setFollowUpQuestion("");
    setError(null);
    setFollowUpError(null);
  }

  function resetAISetup() {
    setSetupComplete(false);
    setSetupError(null);
    setSetupMessage(null);
  }

  function resetAll() {
    resetWorkspace();
    setAiConfig(initialAIConfig);
    setSetupComplete(false);
    window.localStorage.removeItem(STORAGE_KEY);
  }

  function toggleStrategy(strategy: RefinementOption) {
    setSelectedStrategies((current) =>
      current.includes(strategy)
        ? current.filter((item) => item !== strategy)
        : [...current, strategy],
    );
  }

  function downloadReport() {
    if (!workspace) {
      return;
    }

    const report = buildReport(workspace, aiConfig);
    const blob = new Blob([report], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${slugify(
      workspace.versions[workspace.versions.length - 1]?.content.ideaTitle ||
        "startup-idea-report",
    )}.md`;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (!setupComplete) {
    return (
      <SetupGate
        aiConfig={aiConfig}
        setAiConfig={setAiConfig}
        isHostedDeployment={isHostedDeployment}
        localModels={localModels}
        setupError={setupError}
        setupMessage={setupMessage}
        isValidatingSetup={isValidatingSetup}
        onValidate={validateSetup}
      />
    );
  }

  return (
    <section className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
      <div className="grid gap-6">
        <form
          onSubmit={handleSubmit}
          className="glass-card rounded-[2rem] p-6 md:p-8"
        >
          <div className="mb-6 flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium uppercase tracking-[0.18em] text-[var(--muted)]">
                Idea Input
              </p>
              <h2 className="mt-2 text-3xl font-bold">Idea evolution workspace</h2>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-3 rounded-full border border-[var(--border)] bg-white/60 px-4 py-2 text-sm font-medium">
              <input
                type="checkbox"
                className="h-4 w-4 accent-[var(--accent)]"
                checked={form.brutalMode}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    brutalMode: event.target.checked,
                  }))
                }
              />
              Brutal Mode
            </label>
          </div>

          <div className="mb-5 rounded-[1.5rem] border border-[var(--border)] bg-white/55 p-4">
            <p className="text-xs uppercase tracking-[0.16em] text-[var(--muted)]">
              AI Runtime
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
              <span className="rounded-full bg-[var(--foreground)] px-3 py-1.5 font-medium text-white">
                {aiConfig.mode === "local" ? "Local Model" : "API Key"}
              </span>
              <span className="rounded-full border border-[var(--border)] px-3 py-1.5">
                Provider: {aiConfig.provider}
              </span>
              <span className="rounded-full border border-[var(--border)] px-3 py-1.5">
                Model: {aiConfig.model}
              </span>
              <button
                type="button"
                onClick={resetAISetup}
                className="rounded-full border border-[var(--border)] px-3 py-1.5 font-medium"
              >
                Change AI Setup
              </button>
            </div>
          </div>

          <div className="grid gap-5">
            <Field
              label="Idea Title"
              value={form.ideaTitle}
              onChange={(value) =>
                setForm((current) => ({ ...current, ideaTitle: value }))
              }
              placeholder="Automated compliance reporting for mid-sized fintechs"
            />
            <Field
              label="Idea Description"
              value={form.ideaDescription}
              onChange={(value) =>
                setForm((current) => ({ ...current, ideaDescription: value }))
              }
              placeholder="Describe the product clearly in 3-5 sentences."
              multiline
            />
            <Field
              label="Target User"
              value={form.targetUser}
              onChange={(value) =>
                setForm((current) => ({ ...current, targetUser: value }))
              }
              placeholder="Compliance leads at Series B fintech startups"
            />
            <Field
              label="Problem Being Solved"
              value={form.problem}
              onChange={(value) =>
                setForm((current) => ({ ...current, problem: value }))
              }
              placeholder="Compliance reporting is expensive, slow, and audit-stressful."
              multiline
            />
            <Field
              label="Monetization Plan"
              value={form.monetization}
              onChange={(value) =>
                setForm((current) => ({ ...current, monetization: value }))
              }
              placeholder="Usage-based, subscription, service layer, etc."
              multiline
            />
          </div>

          <div className="mt-6 grid gap-4 rounded-[1.5rem] border border-[var(--border)] bg-white/55 p-4">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
                Constraints Mode
              </p>
              <h3 className="mt-2 text-lg font-bold">
                Force realistic MVP thinking
              </h3>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <SelectField
                label="Budget"
                value={form.constraints.budget}
                onChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    constraints: { ...current.constraints, budget: value },
                  }))
                }
                options={["", "₹10K", "₹1L", "₹10L"]}
              />
              <SelectField
                label="Timeline"
                value={form.constraints.timeline}
                onChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    constraints: { ...current.constraints, timeline: value },
                  }))
                }
                options={["", "2 weeks", "1 month", "2 months", "6 months"]}
              />
              <SelectField
                label="Team Size"
                value={form.constraints.teamSize}
                onChange={(value) =>
                  setForm((current) => ({
                    ...current,
                    constraints: { ...current.constraints, teamSize: value },
                  }))
                }
                options={["", "Solo", "2 devs", "3 devs", "5 devs"]}
              />
            </div>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--accent)] px-6 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoading
                ? "Analyzing..."
                : workspace
                  ? "Analyze as New Version"
                  : "Analyze Idea"}
            </button>
            <button
              type="button"
              onClick={resetWorkspace}
              className="inline-flex min-h-12 items-center justify-center rounded-full border border-[var(--border)] bg-white/55 px-6 text-sm font-semibold"
            >
              New Workspace
            </button>
            <button
              type="button"
              onClick={resetAll}
              className="inline-flex min-h-12 items-center justify-center rounded-full border border-[var(--border)] bg-white/55 px-6 text-sm font-semibold"
            >
              Reset All
            </button>
          </div>

          {error ? (
            <div className="mt-5 rounded-3xl border border-[color:rgba(158,43,37,0.2)] bg-[color:rgba(158,43,37,0.08)] px-4 py-3 text-sm text-[var(--danger)]">
              {error}
            </div>
          ) : null}
        </form>

        <div className="glass-card rounded-[2rem] p-6 md:p-8">
          <div className="mb-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium uppercase tracking-[0.18em] text-[var(--muted)]">
                Actions
              </p>
              <h2 className="mt-2 text-2xl font-bold">Decision support</h2>
            </div>
          </div>

          <div className="grid gap-4">
            <div className="rounded-[1.5rem] border border-[var(--border)] bg-white/60 p-4">
              <p className="text-sm font-semibold">Preserve vs Pivot</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setPivotMode("preserve")}
                  className={`rounded-3xl border px-4 py-3 text-left text-sm ${
                    pivotMode === "preserve"
                      ? "border-[var(--accent)] bg-[color:rgba(200,91,42,0.08)]"
                      : "border-[var(--border)] bg-white/60"
                  }`}
                >
                  <span className="block font-semibold">Preserve Core Idea</span>
                  <span className="mt-1 block text-[var(--muted)]">
                    Refine without changing the core intent.
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setPivotMode("pivot")}
                  className={`rounded-3xl border px-4 py-3 text-left text-sm ${
                    pivotMode === "pivot"
                      ? "border-[var(--accent)] bg-[color:rgba(200,91,42,0.08)]"
                      : "border-[var(--border)] bg-white/60"
                  }`}
                >
                  <span className="block font-semibold">Aggressive Pivot</span>
                  <span className="mt-1 block text-[var(--muted)]">
                    Allow changing domain, ICP, or problem.
                  </span>
                </button>
              </div>
            </div>

            <div className="rounded-[1.5rem] border border-[var(--border)] bg-white/60 p-4">
              <p className="text-sm font-semibold">Refinement Strategy</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {strategyOptions.map((option) => {
                  const isActive = selectedStrategies.includes(option.id);

                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => toggleStrategy(option.id)}
                      className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                        isActive
                          ? "bg-[var(--foreground)] text-white"
                          : "border border-[var(--border)] bg-white/65 text-[var(--foreground)]"
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={isRefining || !latestVersion}
                onClick={handleRefine}
                className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--foreground)] px-5 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isRefining ? "Generating..." : "Generate Improved Version"}
              </button>
            </div>

            <button
              type="button"
              disabled={!workspace}
              onClick={downloadReport}
              className="inline-flex min-h-12 items-center justify-center rounded-full border border-[var(--border)] bg-white/55 px-6 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
            >
              Download Report
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-6">
        {!latestVersion ? (
          <div className="glass-card flex min-h-[720px] items-center justify-center rounded-[2rem] p-8 text-center">
            <div className="max-w-xl">
              <h2 className="text-3xl font-bold">
                Structured idea evolution, not a one-shot analyzer
              </h2>
              <p className="mt-4 text-sm leading-7 text-[var(--muted)]">
                Analyze the first version, refine the wedge, track score movement,
                pressure-test tradeoffs with constraints, and keep a versioned
                decision trail. Your AI runtime can now be API-based or local.
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="glass-card rounded-[2rem] p-6 md:p-8">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div>
                  <p className="text-sm font-medium uppercase tracking-[0.18em] text-[var(--muted)]">
                    Latest Version
                  </p>
                  <h2 className="mt-2 text-3xl font-bold">
                    {latestVersion.content.ideaTitle}
                  </h2>
                  <p className="mt-3 max-w-3xl text-sm leading-7 text-[var(--muted)]">
                    {latestAnalysis?.summary}
                  </p>
                </div>
                {latestAnalysis && verdictStyle ? (
                  <span
                    className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${verdictStyle.badge}`}
                  >
                    <span className={`h-2.5 w-2.5 rounded-full ${verdictStyle.dot}`} />
                    v{latestVersion.versionNumber} · {latestAnalysis.verdict}
                  </span>
                ) : null}
              </div>

              <div className="mt-5 grid gap-4 md:grid-cols-3">
                <MetricCard
                  label="Latest Avg Score"
                  value={`${averageScore(latestVersion.analysis.scores)}/10`}
                />
                <MetricCard
                  label="Versions"
                  value={`${workspace?.versions.length ?? 0}`}
                />
                <MetricCard
                  label="Next Move"
                  value={latestVersion.analysis.nextDecision}
                />
              </div>
            </div>

            <div className="glass-card rounded-[2rem] p-6 md:p-8">
              <div className="mb-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium uppercase tracking-[0.18em] text-[var(--muted)]">
                    Version History
                  </p>
                  <h2 className="mt-2 text-2xl font-bold">Iteration tracking</h2>
                </div>
              </div>

              <div className="grid gap-4">
                {workspace?.versions.map((version) => (
                  <div
                    key={version.versionNumber}
                    className="rounded-[1.5rem] border border-[var(--border)] bg-[var(--card-strong)] p-4"
                  >
                    <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                      <div>
                        <p className="text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
                          Version {version.versionNumber}
                        </p>
                        <h3 className="mt-2 text-lg font-bold">
                          {version.content.ideaTitle}
                        </h3>
                        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
                          {version.analysis.reasoning}
                        </p>
                      </div>
                      <div className="min-w-[180px] rounded-2xl border border-[var(--border)] bg-white/65 px-4 py-3 text-sm">
                        <p className="font-semibold">{version.analysis.verdict}</p>
                        <p className="mt-2 text-[var(--muted)]">
                          Avg score: {averageScore(version.analysis.scores)}/10
                        </p>
                      </div>
                    </div>

                    {version.changeSummary.length > 0 ? (
                      <div className="mt-4">
                        <p className="text-sm font-semibold">What changed</p>
                        <BulletList items={version.changeSummary} />
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-card rounded-[2rem] p-6 md:p-8">
              <div className="mb-5">
                <p className="text-sm font-medium uppercase tracking-[0.18em] text-[var(--muted)]">
                  Latest Analysis
                </p>
                <h2 className="mt-2 text-2xl font-bold">Decision workspace</h2>
              </div>

              <div className="grid gap-4">
                <Card title="Refinement Strategy">
                  <BulletList items={latestVersion.analysis.refinementStrategy} />
                </Card>

                <Card title="Weaknesses & Risks">
                  <BulletList items={latestVersion.analysis.risks} />
                </Card>

                <Card title="Improvements">
                  <BulletList items={latestVersion.analysis.improvements} />
                </Card>

                <Card title="Market & Competition">
                  <div className="grid gap-4 md:grid-cols-[1fr_auto] md:items-start">
                    <BulletList items={latestVersion.analysis.competitors} />
                    <div className="rounded-2xl border border-[var(--border)] bg-white/70 px-4 py-3 text-sm">
                      <p className="text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
                        Saturation
                      </p>
                      <p className="mt-2 text-lg font-semibold">
                        {latestVersion.analysis.saturation}
                      </p>
                    </div>
                  </div>
                </Card>

                <Card title="Score Tracking">
                  <div className="grid gap-4">
                    <ScoreTrend
                      label="Problem Clarity"
                      values={workspace?.versions.map(
                        (version) => version.analysis.scores.problem,
                      )}
                    />
                    <ScoreTrend
                      label="Market Demand"
                      values={workspace?.versions.map(
                        (version) => version.analysis.scores.demand,
                      )}
                    />
                    <ScoreTrend
                      label="Differentiation"
                      values={workspace?.versions.map(
                        (version) => version.analysis.scores.differentiation,
                      )}
                    />
                    <ScoreTrend
                      label="Monetization Potential"
                      values={workspace?.versions.map(
                        (version) => version.analysis.scores.monetization,
                      )}
                    />
                  </div>
                </Card>
              </div>
            </div>

            <div className="glass-card rounded-[2rem] p-6 md:p-8">
              <div className="mb-5">
                <p className="text-sm font-medium uppercase tracking-[0.18em] text-[var(--muted)]">
                  Follow-up Chat
                </p>
                <h2 className="mt-2 text-2xl font-bold">Ask better next questions</h2>
              </div>

              <div className="mb-4 flex flex-wrap gap-2">
                {followUpPresets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setFollowUpQuestion(preset)}
                    className="rounded-full border border-[var(--border)] bg-white/60 px-4 py-2 text-sm font-medium"
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <form onSubmit={handleFollowUpSubmit} className="grid gap-4">
                {workspace && workspace.followUps.length > 0 ? (
                  <div className="max-h-[420px] space-y-4 overflow-y-auto rounded-[1.5rem] border border-[var(--border)] bg-white/55 p-4">
                    {workspace.followUps.map((turn, index) => (
                      <div key={`${turn.createdAt}-${index}`} className="space-y-3">
                        <div className="ml-auto max-w-[88%] rounded-[1.4rem] rounded-br-md bg-[var(--foreground)] px-4 py-3 text-sm leading-6 text-white">
                          <span className="mb-1 block text-xs uppercase tracking-[0.16em] text-white/70">
                            Version {turn.versionNumber}
                          </span>
                          {turn.question}
                        </div>
                        <div className="max-w-[92%] rounded-[1.4rem] rounded-bl-md border border-[var(--border)] bg-[var(--card-strong)] px-4 py-3 text-sm leading-7 text-[var(--muted)]">
                          {turn.answer}
                        </div>
                      </div>
                    ))}
                    {isFollowUpLoading ? (
                      <div className="max-w-[92%] rounded-[1.4rem] rounded-bl-md border border-[var(--border)] bg-[var(--card-strong)] px-4 py-3 text-sm text-[var(--muted)]">
                        Thinking through your follow-up...
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="rounded-[1.5rem] border border-dashed border-[var(--border)] bg-white/45 px-4 py-5 text-sm leading-7 text-[var(--muted)]">
                    Ask follow-ups with full context injection: original idea, latest
                    version, scores, prior analysis, and previous follow-up turns.
                  </div>
                )}

                <textarea
                  rows={3}
                  className="w-full resize-y rounded-3xl border border-[var(--border)] bg-white/70 px-4 py-3 text-[15px] outline-none transition placeholder:text-[color:rgba(30,27,24,0.45)] focus:border-[var(--accent)] focus:ring-4 focus:ring-[color:rgba(200,91,42,0.12)]"
                  value={followUpQuestion}
                  onChange={(event) => setFollowUpQuestion(event.target.value)}
                  placeholder="Ask what changed between versions, what to validate next, how to improve defensibility, or what constraints force a better wedge."
                />

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <button
                    type="submit"
                    disabled={isFollowUpLoading || !followUpQuestion.trim()}
                    className="inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--foreground)] px-5 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isFollowUpLoading ? "Answering..." : "Ask Follow-up"}
                  </button>
                  <p className="text-sm leading-6 text-[var(--muted)]">
                    Presets reduce typing friction. Each answer includes version context.
                  </p>
                </div>

                {followUpError ? (
                  <div className="rounded-3xl border border-[color:rgba(158,43,37,0.2)] bg-[color:rgba(158,43,37,0.08)] px-4 py-3 text-sm text-[var(--danger)]">
                    {followUpError}
                  </div>
                ) : null}
              </form>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function SetupGate({
  aiConfig,
  setAiConfig,
  isHostedDeployment,
  localModels,
  setupError,
  setupMessage,
  isValidatingSetup,
  onValidate,
}: {
  aiConfig: AIRuntimeConfig;
  setAiConfig: React.Dispatch<React.SetStateAction<AIRuntimeConfig>>;
  isHostedDeployment: boolean;
  localModels: string[];
  setupError: string | null;
  setupMessage: string | null;
  isValidatingSetup: boolean;
  onValidate: () => Promise<void>;
}) {
  const apiProviders: Exclude<AIProvider, "local">[] = [
    "openai",
    "anthropic",
    "gemini",
  ];

  return (
    <section className="glass-card rounded-[2rem] p-6 md:p-8">
      <div className="mx-auto max-w-4xl">
        <p className="text-sm font-medium uppercase tracking-[0.18em] text-[var(--muted)]">
          Entry Flow
        </p>
        <h2 className="mt-2 text-4xl font-bold">How do you want to run AI?</h2>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--muted)]">
          Choose an API-backed provider or a local Ollama model. The validated
          setup is saved in localStorage for this MVP and used dynamically for
          all analyze, refine, and follow-up requests.
        </p>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <button
            type="button"
            onClick={() =>
              setAiConfig((current) => ({
                ...current,
                mode: "api",
                provider: "openai",
                model: current.mode === "api" ? current.model : defaultApiModels.openai,
              }))
            }
            className={`rounded-[1.75rem] border p-5 text-left ${
              aiConfig.mode === "api"
                ? "border-[var(--accent)] bg-[color:rgba(200,91,42,0.08)]"
                : "border-[var(--border)] bg-white/55"
            }`}
          >
            <p className="text-lg font-bold">Use API Key</p>
            <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
              OpenAI, Anthropic, or Gemini with validation before entering the app.
            </p>
          </button>
          <button
            type="button"
            disabled={isHostedDeployment}
            onClick={() => {
              if (isHostedDeployment) {
                return;
              }

              setAiConfig((current) => ({
                ...current,
                mode: "local",
                provider: "local",
                baseUrl: current.baseUrl || DEFAULT_OLLAMA_URL,
                model: current.model || "qwen3.5:9b",
              }));
            }}
            className={`rounded-[1.75rem] border p-5 text-left ${
              isHostedDeployment
                ? "cursor-not-allowed border-[var(--border)] bg-[color:rgba(30,27,24,0.04)] opacity-60"
                : aiConfig.mode === "local"
                ? "border-[var(--accent)] bg-[color:rgba(200,91,42,0.08)]"
                : "border-[var(--border)] bg-white/55"
            }`}
          >
            <p className="text-lg font-bold">Use Local Model</p>
            <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
              {isHostedDeployment
                ? "Disabled on hosted Vercel deployments because serverless functions cannot reach Ollama on your laptop."
                : "Use an Ollama model on this machine and route all inference locally."}
            </p>
          </button>
        </div>

        {isHostedDeployment ? (
          <div className="mt-6 rounded-[1.5rem] border border-[color:rgba(161,90,20,0.2)] bg-[color:rgba(161,90,20,0.08)] px-4 py-3 text-sm leading-6 text-[var(--warning)]">
            This deployed app supports API providers only. Local Ollama mode is
            available when you run the project locally or self-host it in an
            environment that can reach your Ollama instance.
          </div>
        ) : null}

        {aiConfig.mode === "api" ? (
          <div className="mt-6 rounded-[1.75rem] border border-[var(--border)] bg-white/55 p-5">
            <p className="text-lg font-bold">API Key Path</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {apiProviders.map((provider) => (
                <button
                  key={provider}
                  type="button"
                  onClick={() =>
                    setAiConfig((current) => ({
                      ...current,
                      mode: "api",
                      provider,
                      model: current.provider === provider ? current.model : defaultApiModels[provider],
                    }))
                  }
                  className={`rounded-full px-4 py-2 text-sm font-medium ${
                    aiConfig.provider === provider
                      ? "bg-[var(--foreground)] text-white"
                      : "border border-[var(--border)] bg-white/65"
                  }`}
                >
                  {provider}
                </button>
              ))}
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <Field
                label="Model"
                value={aiConfig.model}
                onChange={(value) =>
                  setAiConfig((current) => ({ ...current, model: value }))
                }
                placeholder={defaultApiModels[aiConfig.provider as Exclude<AIProvider, "local">] || "Enter model name"}
              />
              <Field
                label="API Key"
                value={aiConfig.apiKey}
                onChange={(value) =>
                  setAiConfig((current) => ({ ...current, apiKey: value }))
                }
                placeholder="Paste your provider API key"
              />
            </div>
          </div>
        ) : (
          <div className="mt-6 rounded-[1.75rem] border border-[var(--border)] bg-white/55 p-5">
            <p className="text-lg font-bold">Local Model Path</p>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <SelectField
                label="Model"
                value={aiConfig.model}
                onChange={(value) =>
                  setAiConfig((current) => ({ ...current, model: value }))
                }
                options={Array.from(new Set(localModels))}
              />
              <Field
                label="Ollama Base URL"
                value={aiConfig.baseUrl}
                onChange={(value) =>
                  setAiConfig((current) => ({ ...current, baseUrl: value }))
                }
                placeholder={DEFAULT_OLLAMA_URL}
              />
            </div>
            <div className="mt-4 rounded-[1.4rem] border border-[var(--border)] bg-[var(--card-strong)] px-4 py-3 text-sm text-[var(--muted)]">
              Make sure the selected model is installed and Ollama is reachable.
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            type="button"
            disabled={isValidatingSetup}
            onClick={onValidate}
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-[var(--accent)] px-6 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isValidatingSetup ? "Validating..." : "Validate and Enter App"}
          </button>
          <p className="text-sm leading-6 text-[var(--muted)]">
            Invalid key, no quota, or unreachable local runtime will surface as clean UI errors.
          </p>
        </div>

        {setupMessage ? (
          <div className="mt-4 rounded-3xl border border-[color:rgba(27,127,91,0.22)] bg-[color:rgba(27,127,91,0.08)] px-4 py-3 text-sm text-[var(--success)]">
            {setupMessage}
          </div>
        ) : null}

        {setupError ? (
          <div className="mt-4 rounded-3xl border border-[color:rgba(158,43,37,0.2)] bg-[color:rgba(158,43,37,0.08)] px-4 py-3 text-sm text-[var(--danger)]">
            {setupError}
          </div>
        ) : null}
      </div>
    </section>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  multiline = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  multiline?: boolean;
}) {
  const className =
    "w-full rounded-3xl border border-[var(--border)] bg-white/70 px-4 py-3 text-[15px] outline-none transition placeholder:text-[color:rgba(30,27,24,0.45)] focus:border-[var(--accent)] focus:ring-4 focus:ring-[color:rgba(200,91,42,0.12)]";

  return (
    <label className="grid gap-2">
      <span className="text-sm font-semibold">{label}</span>
      {multiline ? (
        <textarea
          rows={4}
          className={`${className} resize-y`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
        />
      ) : (
        <input
          className={className}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
        />
      )}
    </label>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <label className="grid gap-2">
      <span className="text-sm font-semibold">{label}</span>
      <select
        className="w-full rounded-3xl border border-[var(--border)] bg-white/70 px-4 py-3 text-[15px] outline-none transition focus:border-[var(--accent)] focus:ring-4 focus:ring-[color:rgba(200,91,42,0.12)]"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option || "empty"} value={option}>
            {option || `Select ${label}`}
          </option>
        ))}
      </select>
    </label>
  );
}

function Card({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-[1.75rem] border border-[var(--border)] bg-[var(--card-strong)] p-5">
      <h3 className="text-xl font-bold">{title}</h3>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function BulletList({ items }: { items: string[] }) {
  if (items.length === 0) {
    return <p className="text-sm text-[var(--muted)]">No items returned.</p>;
  }

  return (
    <ul className="mt-3 grid gap-3">
      {items.map((item) => (
        <li
          key={item}
          className="rounded-2xl border border-[var(--border)] bg-white/70 px-4 py-3 text-sm leading-6 text-[var(--muted)]"
        >
          {item}
        </li>
      ))}
    </ul>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[1.5rem] border border-[var(--border)] bg-white/60 p-4">
      <p className="text-xs uppercase tracking-[0.16em] text-[var(--muted)]">
        {label}
      </p>
      <p className="mt-2 text-base font-semibold">{value}</p>
    </div>
  );
}

function ScoreTrend({
  label,
  values = [],
}: {
  label: string;
  values?: number[];
}) {
  const summary = values.map((value) => Math.round(value)).join(" → ");
  const latest = values[values.length - 1] ?? 0;

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-4 text-sm">
        <span className="font-medium">{label}</span>
        <span className="font-semibold">{summary || "No data"}</span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-[color:rgba(30,27,24,0.09)]">
        <div
          className="h-full rounded-full bg-[linear-gradient(90deg,#c85b2a_0%,#efb15d_100%)] transition-all"
          style={{ width: `${Math.max(0, Math.min(10, latest)) * 10}%` }}
        />
      </div>
    </div>
  );
}

function averageScore(scores: AnalyzeIdeaResponse["scores"]) {
  const values = Object.values(scores);
  return (values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1);
}

function buildReport(workspace: IdeaWorkspace, aiConfig: AIRuntimeConfig) {
  const latestVersion = workspace.versions[workspace.versions.length - 1];

  return `# Startup Idea Report

## AI Runtime
- Mode: ${aiConfig.mode}
- Provider: ${aiConfig.provider}
- Model: ${aiConfig.model}

## Idea Summary
- Original title: ${workspace.originalIdea.ideaTitle}
- Latest title: ${latestVersion.content.ideaTitle}
- Target user: ${latestVersion.content.targetUser}
- Problem: ${latestVersion.content.problem}
- Monetization: ${latestVersion.content.monetization || "Not provided"}

## Constraints
- Budget: ${latestVersion.content.constraints.budget || "Not provided"}
- Timeline: ${latestVersion.content.constraints.timeline || "Not provided"}
- Team size: ${latestVersion.content.constraints.teamSize || "Not provided"}

## Latest Analysis
- Summary: ${latestVersion.analysis.summary}
- Verdict: ${latestVersion.analysis.verdict}
- Reasoning: ${latestVersion.analysis.reasoning}
- Next decision: ${latestVersion.analysis.nextDecision}

## Weaknesses
${latestVersion.analysis.risks.map((risk) => `- ${risk}`).join("\n")}

## Improvements
${latestVersion.analysis.improvements.map((item) => `- ${item}`).join("\n")}

## Refinement Strategy
${latestVersion.analysis.refinementStrategy
  .map((item) => `- ${item}`)
  .join("\n")}

## Iterations
${workspace.versions
  .map(
    (version) => `### v${version.versionNumber}
- Title: ${version.content.ideaTitle}
- Verdict: ${version.analysis.verdict}
- Scores: Problem ${version.analysis.scores.problem}, Demand ${version.analysis.scores.demand}, Differentiation ${version.analysis.scores.differentiation}, Monetization ${version.analysis.scores.monetization}
- Rationale: ${version.rationale || "No rationale recorded"}
${version.changeSummary.length > 0 ? version.changeSummary.map((item) => `- ${item}`).join("\n") : ""}`,
  )
  .join("\n\n")}

## Follow-up Chat
${workspace.followUps.length === 0 ? "- No follow-up questions yet." : workspace.followUps
  .map(
    (turn) => `- v${turn.versionNumber} Question: ${turn.question}\n  Answer: ${turn.answer}`,
  )
  .join("\n")}

## Final Score
- Problem Clarity: ${latestVersion.analysis.scores.problem}/10
- Market Demand: ${latestVersion.analysis.scores.demand}/10
- Differentiation: ${latestVersion.analysis.scores.differentiation}/10
- Monetization Potential: ${latestVersion.analysis.scores.monetization}/10
- Average: ${averageScore(latestVersion.analysis.scores)}/10
`;
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
