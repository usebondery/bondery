/**
 * Boot progress singleton.
 *
 * Wraps the BootReporter with no-op functions when no reporter is installed,
 * so buildServer and initializeRuntime stay silent when called by tests.
 */

import type { BootReporter } from "@bondery/helpers/boot";

let reporter: BootReporter | null = null;

/**
 * Install the boot reporter. Call once from main.ts before any boot steps.
 * Pass null to reset (for tests).
 */
export function installBootReporter(reporterInstance: BootReporter | null): void {
  if (reporterInstance === null) {
    reporter = null;
    return;
  }
  if (reporter) {
    throw new Error("Boot reporter already installed");
  }
  reporter = reporterInstance;
}

/**
 * Begin a boot step. No-op if no reporter installed.
 */
export function bootStep(name: string): void {
  if (reporter) {
    reporter.beginStep(name);
  }
}

/**
 * End a boot step. No-op if no reporter installed.
 */
export function bootStepDone(name: string): void {
  if (reporter) {
    reporter.endStep(name);
  }
}

/**
 * Fail a boot step. No-op if no reporter installed.
 */
export function bootStepFail(name: string, error: Error): void {
  if (reporter) {
    reporter.failStep(name, error);
  }
}

/**
 * Print the final boxed summary. No-op if no reporter installed.
 */
export function bootFinish(lines: string[]): void {
  if (reporter) {
    reporter.finish(lines);
  }
}
