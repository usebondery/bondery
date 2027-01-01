/**
 * AI-powered chat session title generation.
 * Generates a concise title from the first user message in a session.
 */

import { generateText } from "ai";
import { getChatModel } from "./provider.js";

/** A title is a few words. Without one the session keeps its default name. */
const TITLE_TIMEOUT_MS = 15_000;

/**
 * Generate a short title for a chat session based on the user's first message.
 *
 * @param userMessage - The text of the user's first message
 * @returns A short title string, or null if generation fails
 */
export async function generateSessionTitle(
  userMessage: string,
  apiKey: string,
): Promise<string | null> {
  const { text } = await generateText({
    abortSignal: AbortSignal.timeout(TITLE_TIMEOUT_MS),
    instructions:
      "Generate a very short title (3-6 words) for a chat conversation based on the user's first message. " +
      "The title should capture the main topic. Do not use quotes or punctuation at the end. " +
      "Reply with only the title, nothing else.",
    maxOutputTokens: 30,
    model: getChatModel(apiKey),
    prompt: userMessage,
  });

  const title = text.trim();
  return title || null;
}
