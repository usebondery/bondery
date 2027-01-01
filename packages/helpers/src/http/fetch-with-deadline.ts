/**
 * Deadlines for outbound calls. No runtime gives `fetch()` a useful one: Node waits five minutes
 * for the headers, and a browser waits as long as the connection stays open.
 *
 * Built on `AbortController` and `setTimeout`, because the extension and the webapp support
 * browsers without `AbortSignal.any`.
 */

/** Response methods that read the body, and so can fail after `fetch()` resolved. */
const BODY_READERS = ["arrayBuffer", "blob", "formData", "json", "text"] as const;

type DeadlineOptions = {
  /** The caller's own signal. Aborting it cancels the call and keeps the caller's reason. */
  signal?: AbortSignal | null | undefined;
  timeoutMs: number;
};

type ResponseDeadlineOptions = DeadlineOptions & {
  /**
   * What must arrive in time. `"body"` is the default. Use `"headers"` only for a response that
   * is streamed on, where the length of the body says nothing about a stuck server.
   */
  covers?: "body" | "headers" | undefined;
};

/**
 * The call took longer than its deadline.
 *
 * It is not an `AbortError`: callers stay silent for one of those, because the user asked for it.
 */
class RequestTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`The request took longer than ${timeoutMs} ms`);
    this.name = "TimeoutError";
  }
}

/** True for a deadline that passed, also one set with `AbortSignal.timeout()`. */
function isRequestTimeoutError(error: unknown): boolean {
  return error instanceof Error && error.name === "TimeoutError";
}

/** In Node, lets the process exit while the timer runs. Browsers return a number and need nothing. */
function unrefTimer(timer: unknown): void {
  if (
    typeof timer === "object" &&
    timer !== null &&
    "unref" in timer &&
    typeof timer.unref === "function"
  ) {
    timer.unref();
  }
}

function startDeadline({ signal: callerSignal, timeoutMs }: DeadlineOptions) {
  const controller = new AbortController();
  const timeoutError = new RequestTimeoutError(timeoutMs);
  let expired = false;

  const abortWithCaller = () => {
    clearTimeout(timer);
    controller.abort(callerSignal?.reason);
  };
  const unlinkCaller = () => callerSignal?.removeEventListener("abort", abortWithCaller);

  const timer = setTimeout(() => {
    expired = true;
    unlinkCaller();
    controller.abort(timeoutError);
  }, timeoutMs);

  if (callerSignal?.aborted) {
    abortWithCaller();
  } else {
    callerSignal?.addEventListener("abort", abortWithCaller, { once: true });
  }

  return {
    /** Stops the clock. The caller's signal still cancels. */
    clearTimer: () => clearTimeout(timer),
    /** Some runtimes reject with a plain `AbortError` whatever the abort reason was. */
    explain: (error: unknown): unknown => (expired ? timeoutError : error),
    finish: () => {
      clearTimeout(timer);
      unlinkCaller();
    },
    /** Keeps the clock running without holding the process open. */
    releaseTimer: () => unrefTimer(timer),
    signal: controller.signal,
  };
}

/** Runs one call that settles when all its work is done, such as a native upload. */
async function withDeadline<T>(
  run: (signal: AbortSignal) => Promise<T>,
  options: DeadlineOptions,
): Promise<T> {
  const deadline = startDeadline(options);
  try {
    return await run(deadline.signal);
  } catch (error) {
    throw deadline.explain(error);
  } finally {
    deadline.finish();
  }
}

/**
 * Runs a call that resolves to a `Response`, for a caller that must build the `fetch()` itself.
 * Everyone else uses `fetchWithDeadline`.
 */
async function withResponseDeadline(
  send: (signal: AbortSignal) => Promise<Response>,
  { covers = "body", ...options }: ResponseDeadlineOptions,
): Promise<Response> {
  const deadline = startDeadline(options);

  let response: Response;
  try {
    response = await send(deadline.signal);
  } catch (error) {
    deadline.finish();
    throw deadline.explain(error);
  }

  if (covers === "headers") {
    deadline.clearTimer();
    return response;
  }

  deadline.releaseTimer();
  for (const name of BODY_READERS) {
    const read = response[name]?.bind(response) as (() => Promise<unknown>) | undefined;
    if (!read) {
      continue;
    }
    Object.defineProperty(response, name, {
      configurable: true,
      value: async () => {
        try {
          return await read();
        } catch (error) {
          throw deadline.explain(error);
        } finally {
          deadline.finish();
        }
      },
    });
  }
  return response;
}

/**
 * `fetch()` with a deadline for the response and, by default, its body. Throws
 * `RequestTimeoutError` when it passes. A caller's own `init.signal` keeps working.
 */
function fetchWithDeadline(
  input: string | URL,
  init: RequestInit | undefined,
  options: Omit<ResponseDeadlineOptions, "signal">,
): Promise<Response> {
  return withResponseDeadline((signal) => fetch(input, { ...init, signal }), {
    ...options,
    signal: init?.signal,
  });
}

export type { ResponseDeadlineOptions };
export {
  fetchWithDeadline,
  isRequestTimeoutError,
  RequestTimeoutError,
  withDeadline,
  withResponseDeadline,
};
