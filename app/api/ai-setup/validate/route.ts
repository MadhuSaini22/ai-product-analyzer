import { NextResponse } from "next/server";
import { validateAIConfig } from "@/lib/ai/providers";
import { parseAIRuntimeConfig } from "@/lib/ai/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    const body = payload as Record<string, unknown>;
    const config = parseAIRuntimeConfig(body.config ?? payload);
    const result = await validateAIConfig(config);
    const status = result.ok ? 200 : 400;

    return NextResponse.json(result, { status });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to validate AI setup.";

    return NextResponse.json(
      {
        ok: false,
        message,
      },
      { status: 400 },
    );
  }
}
