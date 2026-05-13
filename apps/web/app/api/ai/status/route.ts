import { getAiPublicInfo } from "@/lib/ai-runtime";

export async function GET() {
  const { mode, model } = getAiPublicInfo();

  return Response.json({
    mode,
    model,
    endpoints: [
      "GET /api/ai/status",
      "POST /api/ai/search",
      "POST /api/ai/chat",
      "POST /api/ai/project-brief",
      "POST /api/ai/summarize-thread"
    ],
    hint:
      mode === "offline"
        ? "Demo AI: expanded keyword search, tag heuristics, thread summaries. Set OPENAI_API_KEY (+ optional OPENAI_MODEL) for stronger NLP."
        : "Assistive search, tags, summaries, chat, drafts use your OpenAI-compatible Chat Completions endpoint."
  });
}
