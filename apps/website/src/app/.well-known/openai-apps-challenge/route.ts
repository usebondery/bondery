/**
 * Token that OpenAI issued for the Bondery plugin. It is public by design: OpenAI reads it here to
 * prove that we control the domain. It covers `api.usebondery.com` because the portal accepts a
 * parent hostname as the challenge base URL.
 */
const OPENAI_CHALLENGE_TOKEN = "Ovr9h-1j76iGpu-xkfwvTF77f6ezLgVPQaKuOE4rRv8";

export const dynamic = "force-static";

/** OpenAI domain verification. The body must be the exact token as plain text. */
export function GET() {
  return new Response(OPENAI_CHALLENGE_TOKEN, {
    headers: {
      "Cache-Control": "max-age=3600",
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}
