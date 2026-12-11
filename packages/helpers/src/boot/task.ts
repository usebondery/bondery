/**
 * One-line progress for a build or generate script.
 *
 * `runTask` shows a spinner while the work runs and ends on a check mark, the same look as the
 * boot steps of a server. Piped output (turbo, CI) gets the result line only.
 */

import { format } from "node:util";
import { BootReporter } from "#boot/report.js";

type TaskLabels = {
  /** Shown while the work runs, for example "Generating icons". */
  active: string;
  /** Shown on the check mark line, for example "Generated icons". */
  done: string;
};

type RunTaskOptions = {
  /** Reuse one reporter for several tasks. Default: a new reporter. */
  reporter?: BootReporter;
  /**
   * Hold back `console.log` and `console.info` while the work runs, so a library that prints
   * one line per file cannot bury the result. The held lines print to stderr if the work fails.
   * Default: true.
   */
  quiet?: boolean;
};

type ConsoleMethod = (...args: unknown[]) => void;

type HeldConsole = {
  /** Print the held lines to stderr. Call this when the work failed. */
  flush: () => void;
  /** Put `console.log` and `console.info` back. Call this once, in a `finally`. */
  release: () => void;
};

/**
 * Hold back `console.log` and `console.info` until `release`, so a library that prints one
 * line per file cannot bury a progress line. `console.warn` and `console.error` stay visible.
 */
function holdConsoleOutput(): HeldConsole {
  const held: string[] = [];
  // biome-ignore lint/suspicious/noConsole: the helper swaps these two methods to hold back one-line-per-file library output
  const original = { info: console.info, log: console.log };
  const hold: ConsoleMethod = (...args) => {
    held.push(format(...args));
  };
  console.log = hold;
  console.info = hold;
  return {
    flush: () => {
      for (const line of held.splice(0)) {
        process.stderr.write(`${line}\n`);
      }
    },
    release: () => {
      console.log = original.log;
      console.info = original.info;
    },
  };
}

/** Run `work` under a spinner and end on a check mark, or a cross and the error. */
async function runTask<T>(
  labels: TaskLabels,
  work: () => Promise<T> | T,
  options: RunTaskOptions = {},
): Promise<T> {
  const reporter = options.reporter ?? new BootReporter();
  const held = options.quiet === false ? null : holdConsoleOutput();

  reporter.beginStep(labels.active);
  try {
    const result = await work();
    held?.release();
    reporter.endStep(labels.active, labels.done);
    return result;
  } catch (error) {
    held?.release();
    reporter.failStep(labels.active, error instanceof Error ? error : new Error(String(error)));
    held?.flush();
    throw error;
  }
}

export { type HeldConsole, holdConsoleOutput, type RunTaskOptions, runTask, type TaskLabels };
