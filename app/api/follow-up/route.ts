import { NextResponse } from "next/server";
import { answerFollowUpQuestion } from "@/lib/ai/analyze-idea";
import { parseAIRuntimeConfig, parseFollowUpRequest } from "@/lib/ai/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    const body = payload as Record<string, unknown>;
    const config = parseAIRuntimeConfig(body.config);
    const data = parseFollowUpRequest(body.payload ?? payload);
    const response = await answerFollowUpQuestion({ ...data, runtimeConfig: config });

    return NextResponse.json(response);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unable to answer the follow-up right now.";
    const status =
      message.includes("required") || message.includes("Invalid") ? 400 : 500;

    return NextResponse.json({ error: message }, { status });
  }
}
