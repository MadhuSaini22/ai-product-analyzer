import { NextResponse } from "next/server";
import { analyzeIdea } from "@/lib/ai/analyze-idea";
import { parseAIRuntimeConfig, parseAnalyzeIdeaRequest } from "@/lib/ai/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    const body = payload as Record<string, unknown>;
    const config = parseAIRuntimeConfig(body.config);
    const data = parseAnalyzeIdeaRequest(body.idea ?? payload);
    const analysis = await analyzeIdea(config, data);

    return NextResponse.json(analysis);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to analyze the idea.";
    const status =
      message.includes("required") || message.includes("Invalid") ? 400 : 500;

    return NextResponse.json({ error: message }, { status });
  }
}
