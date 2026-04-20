# AI Product Thinker

AI Product Thinker is a product-thinking engine for founders, indie hackers, and product builders who want to pressure-test startup ideas before writing code.

Instead of acting like a generic chatbot, the app is designed as a structured decision system:

- analyze an initial idea
- expose weaknesses and risky assumptions
- suggest sharper positioning and niche wedges
- generate improved versions of the idea
- track how scores evolve over time
- answer follow-up questions with full workspace context
- export the result as a report

The goal is not to generate code. The goal is to help users decide whether an idea is worth pursuing, what is weak about it, and how to evolve it into something more viable.

## What This Project Does

AI Product Thinker turns a one-shot "idea analyzer" into an iterative product strategy workflow.

### Core capabilities

- `Structured analysis`
  Breaks idea evaluation into understanding, competition, risks, improvements, scoring, and verdict.

- `Idea iteration engine`
  Lets users generate stronger follow-up versions of an idea instead of stopping at critique.

- `Version history`
  Stores v1, v2, v3, and beyond in a local workspace so users can compare the evolution of their thinking.

- `Decision support`
  Surfaces next steps, refinement strategy, and preserve-vs-pivot tradeoffs.

- `Follow-up chat with context`
  Follow-up questions use the original idea, the latest version, prior analyses, previous follow-up turns, and scores.

- `Constraints mode`
  Lets users pressure-test ideas using realistic inputs like budget, timeline, and team size.

- `Provider-agnostic AI runtime`
  Users can run the app with API-based providers or local Ollama models, with setup validation before entering the workspace.

- `Export report`
  Produces a shareable markdown report of the idea, versions, analysis, and outcome.

## Product Positioning

This app is intentionally not a general AI assistant.

It is built as a focused product-thinking workflow with:

- a setup gate
- a structured analysis pipeline
- idea refinement loops
- version-aware follow-ups
- deploy-aware runtime behavior

That makes it much closer to a "startup idea evolution engine" than a plain prompt wrapper.

## Screens and UX Flow

### 1. AI setup gate

When the app opens, the user chooses how to run inference:

- `API Key`
  Choose `OpenAI`, `Anthropic`, or `Gemini`, enter a model and API key, then validate access.

- `Local Model`
  Choose an Ollama model and base URL, then validate that the local runtime is reachable.

The chosen runtime config is stored in `localStorage` for the MVP.

### 2. Idea evolution workspace

Once setup is validated, the user enters the main product workspace:

- idea form
- brutal mode toggle
- constraints inputs
- refinement strategy toggles
- preserve-vs-pivot toggle
- version history
- score tracking
- follow-up thread
- report export

## High-Level Workflow

```text
Choose AI Runtime
        |
        v
Validate Setup
        |
        v
Enter Workspace
        |
        v
Submit Idea
        |
        v
Analyze Idea
        |
        v
Review Risks + Strategy + Scores
        |
        +----------------------+
        |                      |
        v                      v
Generate Improved Version   Ask Follow-up Question
        |                      |
        v                      v
Re-analyze Version         Contextual Answer
        |                      |
        +----------+-----------+
                   |
                   v
            Track Progress
                   |
                   v
             Export Report
```

## Architecture

### Architectural diagram

```text
┌──────────────────────────────────────────────────────────────────────┐
│                           Browser / Client                          │
│                                                                      │
│  ┌──────────────────────────────┐   ┌──────────────────────────────┐  │
│  │ Setup Gate                   │   │ Idea Evolution Workspace     │  │
│  │ - provider selection         │   │ - idea form                 │  │
│  │ - local/API mode             │   │ - version history           │  │
│  │ - validation UI              │   │ - refine flow               │  │
│  │ - localStorage persistence   │   │ - follow-up chat            │  │
│  └───────────────┬──────────────┘   └───────────────┬──────────────┘  │
│                  │                                  │                 │
└──────────────────┼──────────────────────────────────┼─────────────────┘
                   │                                  │
                   v                                  v
         ┌─────────────────── Next.js Route Handlers ───────────────────┐
         │                                                              │
         │  POST /api/ai-setup/validate                                 │
         │  GET  /api/ai-setup/local-models                             │
         │  POST /api/analyze-idea                                      │
         │  POST /api/refine-idea                                       │
         │  POST /api/follow-up                                         │
         │                                                              │
         └──────────────────────────────┬───────────────────────────────┘
                                        │
                                        v
                       ┌──────────────────────────────────┐
                       │ lib/ai                          │
                       │                                  │
                       │ providers.ts   -> provider router│
                       │ analyze-idea.ts-> prompt pipeline│
                       │ types.ts       -> schemas/types  │
                       └──────────────────┬───────────────┘
                                          │
                     ┌────────────────────┴────────────────────┐
                     │                                         │
                     v                                         v
         ┌──────────────────────────┐             ┌──────────────────────────┐
         │ API Providers            │             │ Local Runtime            │
         │ - OpenAI                 │             │ - Ollama                 │
         │ - Anthropic              │             │ - local models           │
         │ - Gemini                 │             │ - localhost base URL     │
         └──────────────────────────┘             └──────────────────────────┘
```

### How the architecture is split

- `Frontend`
  The UI is implemented in Next.js App Router with a single primary interactive client component in [components/idea-analyzer.tsx](/Users/madhu/Documents/Test-Dev/new-project-test/components/idea-analyzer.tsx).

- `API layer`
  Next.js route handlers act as the backend interface between the UI and the AI services.

- `AI orchestration layer`
  The logic in `lib/ai` handles parsing, prompt structure, provider routing, and validation.

- `Persistence`
  MVP state is stored in browser `localStorage`, not in a database.

## Tech Stack

- `Next.js` App Router
- `React`
- `TypeScript`
- `Tailwind CSS`
- `Next.js Route Handlers`
- `OpenAI`, `Anthropic`, `Gemini`, or `Ollama`

## Project Structure

```text
.
├── app
│   ├── api
│   │   ├── ai-setup
│   │   │   ├── local-models
│   │   │   │   └── route.ts
│   │   │   └── validate
│   │   │       └── route.ts
│   │   ├── analyze-idea
│   │   │   └── route.ts
│   │   ├── follow-up
│   │   │   └── route.ts
│   │   └── refine-idea
│   │       └── route.ts
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx
├── components
│   └── idea-analyzer.tsx
├── lib
│   └── ai
│       ├── analyze-idea.ts
│       ├── providers.ts
│       └── types.ts
├── .env.example
├── .env.local
├── package.json
└── README.md
```

## AI Runtime Modes

### API mode

Supported providers:

- `OpenAI`
- `Anthropic`
- `Gemini`

The app validates the chosen model/provider/key combination before allowing the user into the workspace.

### Local mode

Supported runtime:

- `Ollama`

The app can list local models and validate access through the configured Ollama base URL.

### Important deployment note

`Local Model` mode is intended for local or self-hosted environments.

On hosted Vercel deployments, Ollama running on your laptop is not reachable from serverless functions. Because of that, the hosted app disables local mode and guides users toward API-based providers instead.

## Analysis Pipeline

The app intentionally avoids a single vague prompt. The analysis is structured into multiple steps:

1. `Idea Understanding`
   Summarize the idea and extract assumptions.

2. `Market & Competition`
   Identify likely competitors and market saturation.

3. `Weaknesses & Risks`
   Explain why the idea may fail, what assumptions are hidden, and where execution gets hard.

4. `Improvement / Pivot Suggestions`
   Suggest better positioning, sharper wedges, and alternative directions.

5. `Scoring`
   Return numeric scores for:
   - problem clarity
   - market demand
   - differentiation
   - monetization potential

6. `Final Verdict`
   Return `Weak Idea`, `Average Idea`, or `Strong Idea` with reasoning.

## Local Persistence

There is no database in the MVP.

The app stores the active workspace in browser `localStorage`, including:

- current draft
- validated AI runtime configuration
- version history
- latest analysis state
- follow-up thread
- refinement preferences

This keeps the MVP simple while still preserving the user journey between reloads.

## Environment Variables

Copy `.env.example` to `.env.local` and adjust values for your setup.

### Example

```env
NEXT_PUBLIC_FORCE_HOSTED_MODE=false

AI_PROVIDER=ollama
AI_MODEL=qwen3.5:9b
OLLAMA_BASE_URL=http://127.0.0.1:11434

OPENAI_API_KEY=
ANTHROPIC_API_KEY=
GEMINI_API_KEY=
```

### Variable reference

- `NEXT_PUBLIC_FORCE_HOSTED_MODE`
  When set to `true`, simulates hosted production behavior locally. This is useful if you want to preview how the app behaves on Vercel, including local-model restrictions.

- `AI_PROVIDER`
  Optional default provider hint for local development.

- `AI_MODEL`
  Optional default model hint for local development.

- `OLLAMA_BASE_URL`
  Base URL for your local Ollama server. Usually `http://127.0.0.1:11434`.

- `OPENAI_API_KEY`
  Optional OpenAI key for API mode.

- `ANTHROPIC_API_KEY`
  Optional Anthropic key for API mode.

- `GEMINI_API_KEY`
  Optional Gemini key for API mode.

## Run Locally

### 1. Install dependencies

```bash
npm install
```

### 2. Create your local env file

```bash
cp .env.example .env.local
```

Then edit `.env.local` for one of the following paths.

### 3. Option A: run with Ollama

Make sure Ollama is installed and running:

```bash
ollama list
```

If your target model is not installed yet, pull or run it first. Example:

```bash
ollama run qwen3.5:9b
```

Recommended `.env.local` values:

```env
NEXT_PUBLIC_FORCE_HOSTED_MODE=false
AI_PROVIDER=ollama
AI_MODEL=qwen3.5:9b
OLLAMA_BASE_URL=http://127.0.0.1:11434
OPENAI_API_KEY=
ANTHROPIC_API_KEY=
GEMINI_API_KEY=
```

### 4. Option B: run with API providers

Set your API key for the provider you want to use:

```env
NEXT_PUBLIC_FORCE_HOSTED_MODE=false
AI_PROVIDER=
AI_MODEL=
OLLAMA_BASE_URL=http://127.0.0.1:11434
OPENAI_API_KEY=your_key_here
ANTHROPIC_API_KEY=
GEMINI_API_KEY=
```

You can also ignore these defaults and choose the provider directly in the app’s setup screen.

### 5. Start the dev server

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

## Simulate Production UX Locally

If you want to preview how the app behaves on hosted Vercel, set:

```env
NEXT_PUBLIC_FORCE_HOSTED_MODE=true
```

Then restart the dev server.

This will:

- disable local Ollama mode in the setup gate
- show the hosted-style messaging
- make the local-model routes behave like the deployed app

Set it back to `false` when you want normal local Ollama behavior again.

## API Endpoints

### `POST /api/ai-setup/validate`

Validates the chosen runtime configuration before the user enters the workspace.

### `GET /api/ai-setup/local-models`

Returns the local Ollama model list when running in a local/self-hosted environment.

### `POST /api/analyze-idea`

Analyzes an idea using the currently selected AI runtime.

### `POST /api/refine-idea`

Generates an improved version of the current idea using:

- current version
- latest analysis
- selected refinement strategies
- preserve-vs-pivot mode

### `POST /api/follow-up`

Answers contextual follow-up questions using:

- original idea
- latest version
- previous analyses
- version history
- prior follow-up turns

## Example Idea Payload

```json
{
  "ideaTitle": "AI compliance assistant for mid-sized fintechs",
  "ideaDescription": "A product that generates audit-ready compliance reporting from transaction and internal operations data.",
  "targetUser": "Compliance teams at regulated fintech companies",
  "problem": "Compliance reporting is expensive, manual, and high-stress.",
  "monetization": "Annual SaaS contract plus onboarding services",
  "brutalMode": true,
  "constraints": {
    "budget": "₹1L",
    "timeline": "1 month",
    "teamSize": "2 devs"
  }
}
```

## Why This Project Is Useful

Most idea tools stop at critique.

This one keeps going:

- it helps users evolve an idea instead of abandoning it immediately
- it shows whether scores improve over time
- it preserves a version trail of the thinking process
- it makes tradeoffs explicit
- it works with both local and API-based AI setups

That makes it useful not just as a demo, but as a practical MVP for startup idea evaluation.

## Future Improvements

Natural next steps for the project:

- add database-backed persistence
- support shared workspaces and authentication
- add richer reporting and export formats
- add analytics around score trends and refinement success
- allow team collaboration around versions and decisions

## Local Development Checklist

Before you start, make sure:

- Node.js and npm are installed
- dependencies are installed with `npm install`
- `.env.local` exists
- if using Ollama, the Ollama server is running
- if using API mode, your provider key is valid

## License

This project currently has no explicit license file in the repository.
