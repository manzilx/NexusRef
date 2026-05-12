import { getAiPublicInfo } from "@/lib/ai-runtime";

export async function GET() {
  const { mode, model } = getAiPublicInfo();

  return Response.json({
    mode,
    model,
    hint:
      mode === "offline"
        ? "Demo AI uses workspace heuristics. Set OPENAI_API_KEY for live model responses (no Entra ID required)."
        : "Live language model enabled via OPENAI_API_KEY."
  });
}
