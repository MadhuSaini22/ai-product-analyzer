import { IdeaAnalyzer } from "@/components/idea-analyzer";

export default function HomePage() {
  const isHostedDeployment = Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.NEXT_PUBLIC_FORCE_HOSTED_MODE === "true",
  );

  return (
    <main className="mx-auto min-h-screen max-w-7xl px-6 py-10 md:px-10 lg:px-12">
      <section className="mb-8 grid gap-6 lg:grid-cols-[1.05fr_0.95fr] lg:items-end">
        <div className="space-y-4">
          <p className="inline-flex rounded-full border border-[var(--border)] bg-white/60 px-4 py-2 text-sm font-medium text-[var(--muted)]">
            AI Product Thinker
          </p>
          <div className="space-y-3">
            <h1 className="max-w-3xl text-4xl leading-tight font-bold md:text-6xl">
              Evolve weak product ideas into sharper, more buildable versions.
            </h1>
            <p className="max-w-2xl text-base leading-7 text-[var(--muted)] md:text-lg">
              Analyze the first version, refine the wedge, track score movement,
              pressure-test tradeoffs with constraints, and keep a versioned
              decision trail instead of a one-shot verdict.
            </p>
          </div>
        </div>

        <div className="glass-card rounded-[2rem] p-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat label="Core" value="Iteration Engine" />
            <Stat label="Memory" value="Local Version History" />
            <Stat label="Outcome" value="Decision Support" />
          </div>
        </div>
      </section>

      <IdeaAnalyzer isHostedDeployment={isHostedDeployment} />
    </main>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-3xl border border-[var(--border)] bg-[var(--card-strong)] p-4">
      <p className="text-xs uppercase tracking-[0.18em] text-[var(--muted)]">
        {label}
      </p>
      <p className="mt-2 text-base font-semibold">{value}</p>
    </div>
  );
}
