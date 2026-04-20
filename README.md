# AI Product Thinker

AI Product Thinker is a lightweight product-thinking engine for pressure-testing and iterating on startup ideas before building them. It analyzes an idea, proposes refinement strategies, generates improved versions, tracks version-by-version score movement, supports contextual follow-up chat, and persists the workspace in localStorage for the MVP.

## Stack

- Next.js App Router
- React
- Tailwind CSS
- Next.js Route Handler API
- OpenAI, Anthropic, or local Ollama via environment variables

## Folder Structure

```text
.
├── app
│   ├── api/analyze-idea/route.ts
│   ├── api/follow-up/route.ts
│   ├── api/refine-idea/route.ts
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
├── package.json
└── README.md
```

## Environment Variables

Copy `.env.example` to `.env.local` and fill in the values you need:

```bash
AI_PROVIDER=ollama
AI_MODEL=
OLLAMA_BASE_URL=http://127.0.0.1:11434
OPENAI_API_KEY=
ANTHROPIC_API_KEY=
```

Notes:

- Set `AI_PROVIDER` to `openai`, `anthropic`, or `ollama`.
- Set `AI_MODEL` to a model that matches the selected provider.
- For Ollama, point `OLLAMA_BASE_URL` at your local server. The default local URL is `http://127.0.0.1:11434`.
- Only the matching API key is required for OpenAI or Anthropic.

### Ollama Example

If you already have `qwen3.5:9b` installed locally, use:

```bash
AI_PROVIDER=ollama
AI_MODEL=qwen3.5:9b
OLLAMA_BASE_URL=http://127.0.0.1:11434
```

Make sure the Ollama app or daemon is running before you start Next.js.

## Run Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## API Contract

### `POST /api/analyze-idea`

Request body:

```json
{
  "ideaTitle": "AI onboarding copilot",
  "ideaDescription": "Improves SaaS activation with personalized next steps.",
  "targetUser": "Seed-stage SaaS founders",
  "problem": "New users sign up but fail to reach activation.",
  "monetization": "Monthly subscription by active user volume",
  "brutalMode": true,
  "constraints": {
    "budget": "₹1L",
    "timeline": "1 month",
    "teamSize": "2 devs"
  }
}
```

Response body:

```json
{
  "summary": "...",
  "assumptions": ["..."],
  "competitors": ["..."],
  "saturation": "Medium",
  "risks": ["..."],
  "improvements": ["..."],
  "refinementStrategy": ["..."],
  "scores": {
    "problem": 7,
    "demand": 6,
    "differentiation": 4,
    "monetization": 5
  },
  "verdict": "Average Idea",
  "reasoning": "...",
  "nextDecision": "..."
}
```

### `POST /api/refine-idea`

Generates a stronger v2 idea using:

- latest idea
- latest analysis
- selected refinement strategies
- preserve-vs-pivot mode

### `POST /api/follow-up`

Answers contextual follow-up questions using:

- original idea
- latest version
- current analysis
- version history
- follow-up thread

## Product Flow

The v2 app is built around an idea-evolution loop:

1. Analyze the original idea
2. Review critique and refinement strategy
3. Generate an improved version
4. Re-analyze and track score movement
5. Ask follow-up questions with full workspace context
6. Export a shareable report

## Persistence

For the MVP, there is no database. The active workspace is stored in browser `localStorage`, including:

- current draft
- original idea
- version history
- follow-up thread
- refinement preferences
