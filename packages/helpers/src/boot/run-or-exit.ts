import { format } from "node:util";

/** How long the cleanup may take before the process ends without it. */
const DEFAULT_CLEANUP_TIMEOUT_MS = 5000;

type RunBootOptions = {
  /** Runs once after a failure, for example to send buffered logs. A failure in it is reported. */
  cleanup?: () => Promise<void>;
  cleanupTimeoutMs?: number;
  /** Writes the error. Default: stderr, with the stack. */
  report?: (error: unknown) => void;
};

function writeToStderr(error: unknown): void {
  process.stderr.write(`${format(error)}\n`);
}

/**
 * Run the startup of a server process, and end the process with exit code 1 when it fails.
 *
 * Neither a thrown error nor `process.exitCode` is enough. Next.js catches an error from
 * `register()` and then answers every request with 500. `process.exitCode` counts only when the
 * event loop is empty, and an open database pool keeps it busy forever. The process then looks
 * alive, so Docker never restarts it.
 *
 * The cleanup gets a limited time, because it often waits for the service that just failed.
 */
async function runBootOrExit(
  boot: () => Promise<void> | void,
  options: RunBootOptions = {},
): Promise<void> {
  const {
    cleanup,
    cleanupTimeoutMs = DEFAULT_CLEANUP_TIMEOUT_MS,
    report = writeToStderr,
  } = options;
  try {
    await boot();
  } catch (error) {
    report(error);
    if (cleanup) {
      await Promise.race([
        cleanup().catch(report),
        new Promise<void>((resolve) => {
          setTimeout(resolve, cleanupTimeoutMs);
        }),
      ]);
    }
    // biome-ignore lint/nursery/noProcessExit: Nothing else ends a process with open connections, see above.
    process.exit(1);
  }
}

export type { RunBootOptions };
export { runBootOrExit };
