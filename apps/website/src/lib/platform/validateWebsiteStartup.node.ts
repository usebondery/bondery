import "server-only";

import {
  BootReporter,
  readNextBoundOrigin,
  readNextProcessStartTime,
  runBootOrExit,
} from "@bondery/helpers/boot";
import {
  readBuildMetadata,
  readRuntimeProductVersion,
} from "@bondery/helpers/infra/build-metadata";
import { getWebsiteUrl } from "@/lib/env";
import { validateWebsiteRuntimeEnv } from "@/lib/platform/readyEnv";
import { buildWebsiteBootSummary } from "@/lib/platform/websiteBootSummary";

const RUNTIME_ENV_STEP = "Runtime env";

function validateWebsiteStartup(): void {
  const startedAt = readNextProcessStartTime();
  const reporter = new BootReporter(startedAt === undefined ? {} : { startedAt });

  const packageVersion = readRuntimeProductVersion("1.11.5");
  const { version = packageVersion, gitSha } = readBuildMetadata();
  reporter.header(`Bondery Website ${version}`);

  reporter.beginStep(RUNTIME_ENV_STEP);
  try {
    validateWebsiteRuntimeEnv();
    reporter.endStep(RUNTIME_ENV_STEP);
  } catch (error) {
    const failure = error instanceof Error ? error : new Error(String(error));
    reporter.failStep(RUNTIME_ENV_STEP, failure);
    throw error;
  }

  reporter.finish(buildWebsiteBootSummary(readNextBoundOrigin(), getWebsiteUrl(), gitSha));
}

/** Validate the startup, and end the process when it fails. Node only: never import from Edge. */
export async function startWebsite(): Promise<void> {
  await runBootOrExit(validateWebsiteStartup);
}
