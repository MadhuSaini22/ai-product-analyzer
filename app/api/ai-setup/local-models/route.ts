import { NextResponse } from "next/server";
import { listLocalModels } from "@/lib/ai/providers";

export const runtime = "nodejs";

export async function GET() {
  if (process.env.VERCEL || process.env.VERCEL_ENV) {
    return NextResponse.json(
      {
        error:
          "Local Ollama models are not available on hosted Vercel deployments.",
        models: [],
      },
      { status: 400 },
    );
  }

  try {
    const models = await listLocalModels();
    return NextResponse.json({ models });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to load local models.";

    return NextResponse.json({ error: message, models: [] }, { status: 500 });
  }
}
