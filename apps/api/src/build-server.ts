/**
 * Production server factory: buildApp + runtime lifecycle (auth verify, sync wake).
 */

import { buildApp } from "./build-app.js";
import { registerAuthRoutes } from "./lib/auth/routes.js";
import { shutdownRedis } from "./lib/data/redis.js";
import { stopJobs } from "./lib/jobs/index.js";
import { shutdownEmailTransporter } from "./lib/notifications/transporter.js";
import {
  type ApiTlsConfig,
  loadApiTlsOptions,
  resolveApiTlsConfig,
} from "./lib/platform/api-tls.js";
import { verifyAuthRuntime } from "./lib/platform/auth/strategies.js";
import { bootStep, bootStepDone, bootStepFail } from "./lib/platform/boot/progress.js";
import type { AppFastifyInstance } from "./lib/platform/fastify-types.js";
import { logFeatureAvailability } from "./lib/platform/features.js";
import { initializeRuntime } from "./lib/platform/init-runtime.js";
import { registerNotFoundRateLimit, registerRateLimit } from "./lib/platform/rate-limit.js";
import { shutdownPosthogLogs } from "./lib/platform/telemetry/posthog-logs.js";
import { shutdownSyncWakeRuntime } from "./lib/sync/wake/index.js";
import { shutdownPosthog } from "./services/analytics/posthog-client.js";
import { registerAccountCleanupJob } from "./services/me/account-cleanup.js";
import { registerReminderDigestJob } from "./services/notifications/register-reminder-job.js";

export type ApiServer = {
  app: AppFastifyInstance;
  /** The certificate files the server was started with, for the boot log and expiry check. */
  tls: ApiTlsConfig;
};

export async function buildServer(): Promise<ApiServer> {
  // HTTPS only: without the certificate the API does not start (docs/adr/0031).
  bootStep("TLS certificates");
  const tls = resolveApiTlsConfig();
  bootStepDone("TLS certificates");

  bootStep("Fastify app");
  const fastify = await buildApp({ https: loadApiTlsOptions(tls) });
  bootStepDone("Fastify app");

  const deps = await initializeRuntime(fastify);
  await registerRateLimit(fastify, deps.redis.commands);
  registerNotFoundRateLimit(fastify);

  await registerAuthRoutes(fastify);

  fastify.addHook("onReady", async () => {
    await registerReminderDigestJob(fastify.log);
    await registerAccountCleanupJob(fastify.log);
  });

  fastify.addHook("onClose", async () => {
    await stopJobs();
    // After workers drain — reminder digest may be mid-send.
    await shutdownEmailTransporter();
    await shutdownSyncWakeRuntime();
    await shutdownRedis();
    // Last, so errors logged by the shutdown steps above are still sent.
    await shutdownPosthog();
    await shutdownPosthogLogs();
  });

  bootStep("Auth runtime");
  try {
    await verifyAuthRuntime(fastify);
    bootStepDone("Auth runtime");
  } catch (error) {
    bootStepFail("Auth runtime", error as Error);
    throw error;
  }

  // An optional feature never stops the boot, so say once which ones this deployment cannot
  // offer. The registry drives the line, so a new feature needs no new boot code.
  logFeatureAvailability(fastify);

  return { app: fastify, tls };
}
