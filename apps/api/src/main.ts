/**
 * Bondery API Server startup. Loaded by `index.ts` after telemetry has started.
 */

import type { FastifyInstance } from "fastify";
import "./fastify-plugin-types.js";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { BootReporter, runBootOrExit } from "@bondery/helpers/boot";
import {
  readBuildMetadata,
  readRuntimeProductVersion,
} from "@bondery/helpers/infra/build-metadata";
import {
  apiCertificateDaysLeft,
  logApiCertificateExpiry,
  resolveListenAddress,
} from "./lib/platform/api-tls.js";
import {
  bootFinish,
  bootStep,
  bootStepDone,
  bootStepFail,
  installBootReporter,
} from "./lib/platform/boot/progress.js";
import logger from "./lib/platform/logger.js";
import { assertRequiredEnvAtStartup } from "./lib/platform/required-env.js";
import { shutdownPosthogLogs } from "./lib/platform/telemetry/posthog-logs.js";
import { shutdownPosthog } from "./services/analytics/posthog-client.js";

const GIT_SHORT_SHA_LENGTH = 7;

/** The API app directory, which holds the local env file for this environment. */
function apiAppPath(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), "..");
}

/** Set once the server is built, so a later boot failure can close what it opened. */
let builtServer: Pick<FastifyInstance, "close"> | null = null;

/** Send the logs of a failed boot. Closing the server also stops the jobs and connections. */
async function shutDownFailedBoot(): Promise<void> {
  if (builtServer) {
    await builtServer.close();
    return;
  }
  await shutdownPosthog();
  await shutdownPosthogLogs();
}

async function start() {
  const reporter = new BootReporter();
  installBootReporter(reporter);

  const packageVersion = readRuntimeProductVersion("1.11.5");
  const { version = packageVersion, gitSha } = readBuildMetadata();
  reporter.header(`Bondery API ${version}`);
  reporter.startMessage("Starting the API server...");

  bootStep("Environment");
  try {
    const warnings = assertRequiredEnvAtStartup(apiAppPath());
    bootStepDone("Environment");
    for (const warning of warnings) {
      reporter.line(`Warning: ${warning.message}`);
    }
  } catch (error) {
    bootStepFail("Environment", error as Error);
    throw error;
  }

  // Loaded after the check above. The auth module reads its secret as it loads, so an earlier
  // import would stop at that one setting and hide the others.
  const { buildServer } = await import("./build-server.js");
  const { app: server, tls } = await buildServer();
  builtServer = server;

  const environment = process.env["NODE_ENV"] || "development";
  const { port, host } = resolveListenAddress(server.config, environment);
  const isDevelopment = environment === "development";

  bootStep("Listening");
  try {
    await server.listen({ host, port });
    bootStepDone("Listening");
  } catch (error) {
    bootStepFail("Listening", error as Error);
    throw error;
  }

  const certificateDaysLeft = apiCertificateDaysLeft(tls);
  server.log.info(
    { certificateDaysLeft, gitSha, tlsMinVersion: "TLSv1.3", version },
    `Bondery API running at https://${host}:${port}`,
  );
  logApiCertificateExpiry(server.log, certificateDaysLeft);

  if (isDevelopment) {
    bootStep("Bootstrap");
    try {
      const { runDevelopmentBootstrap } = await import("./lib/bootstrap/dev-startup.js");
      await runDevelopmentBootstrap();
      bootStepDone("Bootstrap");
    } catch (error) {
      bootStepFail("Bootstrap", error as Error);
      throw error;
    }
  }

  const boundUrl = `https://${host}:${port}`;
  const publicApiUrl = server.config.BONDERY_PUBLIC_API_URL;
  const websiteUrl = server.config.BONDERY_PUBLIC_WEBSITE_URL;
  const docsUrl = `${websiteUrl}/docs`;

  const summaryLines: string[] = [];
  summaryLines.push(`URL: ${boundUrl}`);
  if (publicApiUrl && publicApiUrl !== boundUrl) {
    summaryLines.push(`Public URL: ${publicApiUrl}`);
  }
  summaryLines.push(`Docs: ${docsUrl}`);
  if (gitSha) {
    summaryLines.push(`Git: ${gitSha.slice(0, GIT_SHORT_SHA_LENGTH)}`);
  }

  bootFinish(summaryLines);
}

await runBootOrExit(start, {
  cleanup: shutDownFailedBoot,
  // No Fastify logger: `server` does not exist yet when `buildServer()` throws.
  report: (error) => logger.error(error),
});
