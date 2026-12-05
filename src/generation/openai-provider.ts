import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { WireDraftSchema, fromWire } from "./wire-schema";
import {
  GenerationError,
  type GenerationRequest,
  type StoryboardProvider,
  type ProviderResult,
} from "./contracts";
import { INSTRUCTIONS, generationInput } from "./prompt";
export class OpenAIStoryboardProvider implements StoryboardProvider {
  readonly name = "openai" as const;
  private client: OpenAI;
  constructor(
    private settings: {
      apiKey: string;
      model: string;
      timeoutMs?: number;
      maxOutputTokens?: number;
      fetch?: typeof fetch;
    },
  ) {
    if (!settings.apiKey || !settings.model)
      throw new GenerationError(
        "configuration",
        "OPENAI_API_KEY and OPENAI_MODEL are required for openai mode.",
      );
    this.client = new OpenAI({
      apiKey: settings.apiKey,
      maxRetries: 0,
      timeout: settings.timeoutMs ?? 60000,
      fetch: settings.fetch,
    });
  }
  async generate(request: GenerationRequest): Promise<ProviderResult> {
    return this.requestResponse(INSTRUCTIONS, generationInput(request));
  }
  async repair(
    request: GenerationRequest,
    invalidDraft: unknown,
    validationError: string,
  ): Promise<ProviderResult> {
    const repairInstructions = `${INSTRUCTIONS}
Your previous JSON draft failed validation. Fix ONLY the reported validation issues while keeping the educational quality and exact topic/channel intact.`;
    const repairInput = JSON.stringify({
      request,
      validationError,
      previousDraft: invalidDraft,
    });
    return this.requestResponse(repairInstructions, repairInput);
  }
  private async requestResponse(
    instructions: string,
    input: string,
  ): Promise<ProviderResult> {
    try {
      const response = await this.client.responses.create({
        model: this.settings.model,
        store: false,
        instructions,
        input,
        max_output_tokens: this.settings.maxOutputTokens ?? 7000,
        text: { format: zodTextFormat(WireDraftSchema, "video_storyboard") },
      });
      if (
        response.output.some(
          (item) =>
            item.type === "message" &&
            item.content.some((c) => c.type === "refusal"),
        )
      )
        throw new GenerationError(
          "refused",
          "The model refused this request. Revise the topic or input.",
        );
      if (response.status !== "completed")
        throw new GenerationError(
          "incomplete",
          "The model response did not complete. Review the token budget and request before retrying.",
        );
      if (!response.output_text)
        throw new GenerationError(
          "empty_output",
          "The response contained no storyboard text.",
        );
      let draft: unknown;
      try {
        draft = fromWire(JSON.parse(response.output_text));
      } catch {
        throw new GenerationError(
          "invalid_output",
          "Model output was not valid structured storyboard JSON.",
        );
      }
      return {
        draft,
        model: response.model,
        responseId: response.id,
        usage: response.usage
          ? {
              inputTokens: response.usage.input_tokens,
              outputTokens: response.usage.output_tokens,
            }
          : undefined,
      };
    } catch (error) {
      if (error instanceof GenerationError) throw error;
      if (error instanceof OpenAI.APIConnectionError)
        throw new GenerationError(
          "connection",
          "OpenAI connection failed or timed out.",
          true,
        );
      if (error instanceof OpenAI.APIError) {
        const status = error.status;
        const quota = error.code === "insufficient_quota";
        const retryable =
          !quota &&
          !!status &&
          ([408, 409, 429].includes(status) || status >= 500);
        const retry = error.headers?.get("retry-after");
        const parsed = retry ? Number(retry) : 0;
        throw new GenerationError(
          quota
            ? "quota_exceeded"
            : status === 401
              ? "authentication"
              : `http_${status ?? "unknown"}`,
          quota
            ? "OpenAI quota is exhausted."
            : `OpenAI request failed (${status ?? "unknown status"}).`,
          retryable,
          Number.isFinite(parsed)
            ? Math.max(0, Math.min(30000, parsed * 1000))
            : 0,
        );
      }
      throw new GenerationError(
        "provider_failure",
        "OpenAI request failed before a valid response was available.",
      );
    }
  }
}
