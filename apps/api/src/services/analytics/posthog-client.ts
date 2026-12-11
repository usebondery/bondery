import { resolvePosthogConnection } from "@bondery/helpers/features";
import { type EventMessage, PostHog } from "posthog-node";
import { isTestEnvironment } from "../../lib/platform/runtime-env.js";
import { scrubEmails } from "../../lib/platform/telemetry/redact.js";

let client: PostHog | null | undefined;

/**
 * Removes email addresses from the messages of an `$exception` event. Error messages
 * come from databases, mail servers and SDKs, and can quote an address. Other events
 * pass through unchanged.
 */
export function scrubExceptionEvent(event: EventMessage | null): EventMessage | null {
  if (event?.event !== "$exception") {
    return event;
  }

  const exceptions = event.properties?.["$exception_list"];
  if (!Array.isArray(exceptions)) {
    return event;
  }

  const exceptionList: unknown[] = [];
  for (const exception of exceptions) {
    const value = (exception as { value?: unknown } | null)?.value;
    exceptionList.push(
      typeof value === "string"
        ? { ...(exception as object), value: scrubEmails(value) }
        : exception,
    );
  }

  return {
    ...event,
    properties: {
      ...event.properties,
      $exception_list: exceptionList,
    },
  };
}

/**
 * The one PostHog client for the API process, or `null` when no project key is set
 * (local dev, self-hosted) or in tests.
 *
 * Exception autocapture reports uncaught exceptions and unhandled rejections.
 * Request failures are reported by `captureServerException`.
 */
export function getPosthogClient(): PostHog | null {
  if (client !== undefined) {
    return client;
  }

  const connection = resolvePosthogConnection(process.env);
  client =
    connection && !isTestEnvironment()
      ? new PostHog(connection.projectKey, {
          beforeSend: scrubExceptionEvent,
          enableExceptionAutocapture: true,
          flushAt: 1,
          flushInterval: 0,
          host: connection.host,
        })
      : null;

  return client;
}

/** Sends anything still queued. Call once when the server stops. */
export async function shutdownPosthog(): Promise<void> {
  const current = client;
  client = undefined;
  if (!current) {
    return;
  }

  try {
    await current.shutdown();
  } catch {
    // Best effort: a failed final flush must not block process exit.
  }
}
