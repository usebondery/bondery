import "server-only";

import { BootReporter, readNextBoundOrigin, readNextProcessStartTime } from "@bondery/helpers/boot";
import {
  readBuildMetadata,
  readRuntimeProductVersion,
} from "@bondery/helpers/infra/build-metadata";
import type { WebappRuntimeConfig } from "@bondery/schemas";
import {
  type InternalApiTlsOutcome,
  trustInternalApiCa,
} from "@/lib/platform/internalApiTls.server";
import { validateWebappRuntimeConfigAtStartup } from "@/lib/platform/runtimeConfig.server";
import { buildWebappBootSummary } from "@/lib/platform/webappBootSummary";

/** Node-only startup validation (throws on failure — never import from Edge). */
export function validateWebappStartup(): void {
  const startedAt = readNextProcessStartTime();
  const reporter = new BootReporter(startedAt === undefined ? {} : { startedAt });

  const packageVersion = readRuntimeProductVersion("1.11.5");
  const { version = packageVersion, gitSha } = readBuildMetadata();
  reporter.header(`Bondery Webapp ${version}`);

  reporter.beginStep("Runtime config");
  let config: WebappRuntimeConfig;
  try {
    config = validateWebappRuntimeConfigAtStartup();
    reporter.endStep("Runtime config");
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    reporter.failStep("Runtime config", err);
    process.exitCode = 1;
    throw error;
  }

  reporter.beginStep("API trust store");
  let tls: InternalApiTlsOutcome;
  try {
    tls = trustInternalApiCa();
    reporter.endStep("API trust store");
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    reporter.failStep("API trust store", err);
    process.exitCode = 1;
    throw error;
  }

  if (tls.warning) {
    reporter.line(tls.warning);
  }

  const summaryLines = buildWebappBootSummary(
    readNextBoundOrigin(),
    config.webappUrl,
    config.apiBaseUrl,
    tls.caFile,
    gitSha,
  );
  reporter.finish(summaryLines);
}
