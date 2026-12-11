import { createAnthropic } from "@ai-sdk/anthropic";
import type { ChatModelId } from "./models.js";
import { resolveAnthropicModelId } from "./models.js";

/**
 * The Anthropic key this deployment holds, handed over once at boot.
 *
 * The module reads no environment variable. What counts as a real key is the `ai-chat` registry
 * entry's rule, applied once by the boot wiring, so the chat provider and the health report can
 * no longer disagree about the same key (ADR 0038 section 5).
 */
let apiKey: string | null = null;

/** Hands the chat provider its key, or `null` when this deployment holds no real one. */
export function configureChatProvider(key: string | null): void {
  apiKey = key;
}

/** The Anthropic key, or `null` when AI chat is not available on this deployment. */
export function getChatApiKey(): string | null {
  return apiKey;
}

/**
 * Creates the LLM provider instance for the chat agent.
 * Uses Anthropic Claude, abstracted via AI SDK for easy swapping.
 *
 * `modelId` is the public chat model id. An omitted id stays on the default,
 * so title generation and old clients keep the cheap model.
 *
 * The key is passed in rather than read here, because a chat turn and its title generation must
 * use the one key the request started with.
 *
 * @returns An AI SDK-compatible language model.
 */
export function getChatModel(key: string, modelId?: ChatModelId) {
  const anthropic = createAnthropic({
    apiKey: key,
  });

  return anthropic(resolveAnthropicModelId(modelId));
}
