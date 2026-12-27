import type { InterceptableWindow } from "#instagram/profile/interceptor.js";
import type { LogSink } from "#shared/log.js";

export const TARGET_URL = "https://www.instagram.com/graphql/query?query_hash=abc";
export const OTHER_URL = "https://www.instagram.com/api/v1/feed";

export const silentLog: LogSink = {
  debug: () => undefined,
  error: () => undefined,
  warn: () => undefined,
};

/** A window whose `fetch` answers every request with `body`, and that counts the calls. */
export function createFakeWindow(body: unknown): { calls: string[]; win: InterceptableWindow } {
  const calls: string[] = [];
  const win = {
    fetch: (async (input: RequestInfo | URL) => {
      calls.push(String(input));
      return new Response(JSON.stringify(body), { status: 200 });
    }) as typeof fetch,
    XMLHttpRequest: class PlainXhr {} as unknown as typeof XMLHttpRequest,
  };
  return { calls, win };
}
