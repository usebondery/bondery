/**
 * Bondery API Server startup. Loaded by `index.ts` after telemetry has started.
 */

import "fastify";
import "./fastify-plugin-types.js";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { detachPromise } from "@bondery/helpers/async";
import { BootReporter } from "@bondery/helpers/boot";
import {
  readBuildMetadata,
  readRuntimeProductVersion,
} from "@bondery/helpers/infra/build-metadata";
import { buildServer } from "./build-server.js";

import { runDevelopmentBootstrap } from "./lib/bootstrap/dev-startup.js";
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

const GIT_SHORT_SHA_LENGTH = 7;

/** The API app directory, which holds the local env file for this environment. */
function apiAppPath(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), "..");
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
    assertRequiredEnvAtStartup(apiAppPath());
    bootStepDone("Environment");
  } catch (error) {
    bootStepFail("Environment", error as Error);
    throw error;
  }

  const { app: server, tls } = await buildServer();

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

detachPromise(start(), (error) => {
  // A rejection reaches no Fastify logger, because `server` does not exist yet when
  // `buildServer()` throws. Log through the shared logger and fail the process.
  logger.error(error);
  process.exitCode = 1;
});

export { buildApp } from "./build-app.js";
export { buildServer } from "./build-server.js";
