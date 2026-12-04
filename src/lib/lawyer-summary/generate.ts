import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { getAnthropicApiKey } from "@/lib/env";
import { SUMMARY_MODEL, SYSTEM_PROMPT, buildUserMessage, readDraft, type DraftResult, type SummaryContext } from "./draft";

export function isSummaryAiConfigured(): boolean {
  return getAnthropicApiKey() !== undefined;
}

// Calls Claude once and returns the draft text (without the header). Never throws: every failure becomes a
// Turkish message the panel can show. The transcript is sent to Anthropic and not stored by this app.
export async function generateLawyerSummaryDraft(
  transcript: string,
  ctx: Pick<SummaryContext, "packageName">,
): Promise<DraftResult & { model?: string }> {
  const apiKey = getAnthropicApiKey();
  if (!apiKey) return { ok: false, error: "Yapay zekâ anahtarı (ANTHROPIC_API_KEY) ayarlı değil." };

  const client = new Anthropic({ apiKey, timeout: 100_000, maxRetries: 2 });
  try {
    const message = await client.beta.messages.create({
      model: SUMMARY_MODEL,
      max_tokens: 16_000,
      output_config: { effort: "medium" },
      // On a safety decline the API retries on a fallback model inside the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: buildUserMessage(transcript, ctx) }],
    });
    const result = readDraft(message);
    return result.ok ? { ...result, model: message.model } : result;
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      return { ok: false, error: "Yapay zekâ anahtarı geçersiz. Yöneticiye haber verin." };
    }
    if (error instanceof Anthropic.RateLimitError) {
      return { ok: false, error: "Yapay zekâ şu an yoğun. Bir dakika sonra tekrar deneyin." };
    }
    if (error instanceof Anthropic.APIConnectionTimeoutError) {
      return { ok: false, error: "Yapay zekâ zamanında cevap vermedi. Tekrar deneyin." };
    }
    if (error instanceof Anthropic.APIError) {
      console.error("lawyer summary: Anthropic API error", error.status);
      return { ok: false, error: "Taslak oluşturulamadı. Biraz sonra tekrar deneyin." };
    }
    console.error("lawyer summary: unexpected error");
    return { ok: false, error: "Taslak oluşturulamadı. Biraz sonra tekrar deneyin." };
  }
}
