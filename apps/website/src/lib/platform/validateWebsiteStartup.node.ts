import "server-only";

import { BootReporter, readNextBoundOrigin, readNextProcessStartTime } from "@bondery/helpers/boot";
import {
  readBuildMetadata,
  readRuntimeProductVersion,
} from "@bondery/helpers/infra/build-metadata";
import { getWebsiteUrl } from "@/lib/env";
import { validateWebsiteRuntimeEnv } from "@/lib/platform/readyEnv";
import { buildWebsiteBootSummary } from "@/lib/platform/websiteBootSummary";

const RUNTIME_ENV_STEP = "Runtime env";

/** Node-only startup validation (throws on failure — never import from Edge). */
export function validateWebsiteStartup(): void {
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
    process.exitCode = 1;
    throw error;
  }

  reporter.finish(buildWebsiteBootSummary(readNextBoundOrigin(), getWebsiteUrl(), gitSha));
}
