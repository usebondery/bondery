import type { FeatureSnapshot } from "@bondery/helpers/features";
import {
  probeConfigured,
  probeObjectStorage,
  probePostgres,
  probeRedis,
  probeSmtp,
} from "./probes.js";
import type { HealthCheckConfig, HealthReport, HealthServices, HealthStatus } from "./types.js";

const CACHE_TTL_MS = 60_000;

let cachedReport: HealthReport | null = null;
let cacheExpiresAt = 0;

function deriveOverallStatus(services: HealthServices): HealthStatus {
  const critical = [services.postgres, services.storage, services.smtp, services.redis];

  if (critical.some((service) => !service.ok)) {
    return "unhealthy";
  }

  const optionalConfigured = [services.anthropic, services.stripe, services.mapy];

  if (optionalConfigured.some((service) => service.configured && !service.ok)) {
    return "degraded";
  }

  return "ok";
}

async function runProbes(
  config: HealthCheckConfig,
  features: FeatureSnapshot,
): Promise<HealthServices> {
  const storageConfig = {
    accessKeyId: config.storageS3AccessKeyId,
    endpoint: config.storageS3Endpoint,
    region: config.storageS3Region,
    secretAccessKey: config.storageS3SecretAccessKey,
  };

  const [postgres, storage, redis, smtp] = await Promise.all([
    probePostgres(),
    probeObjectStorage(storageConfig),
    probeRedis(config.redisUrl),
    probeSmtp(),
  ]);

  // The snapshot the API runs on, not a second reading of the same env. `/health` cannot call
  // an integration configured while a route refuses to use it, or the other way round.
  return {
    anthropic: probeConfigured(features["ai-chat"].isConfigured),
    mapy: probeConfigured(features["address-lookup"].isConfigured),
    postgres,
    redis,
    smtp,
    storage,
    stripe: probeConfigured(features.billing.isConfigured),
  };
}

async function loadAndStoreHealthReport(
  config: HealthCheckConfig,
  features: FeatureSnapshot,
  now: number,
): Promise<HealthReport> {
  const services = await runProbes(config, features);
  const nextExpiresAt = now + CACHE_TTL_MS;
  const report: HealthReport = {
    cached: false,
    cacheExpiresAt: new Date(nextExpiresAt).toISOString(),
    services,
    status: deriveOverallStatus(services),
    timestamp: new Date().toISOString(),
  };
  cacheExpiresAt = nextExpiresAt;
  cachedReport = report;
  return report;
}

export async function getHealthReport(
  config: HealthCheckConfig,
  features: FeatureSnapshot,
): Promise<HealthReport> {
  const now = Date.now();

  if (cachedReport && now < cacheExpiresAt) {
    return {
      ...cachedReport,
      cached: true,
    };
  }

  return loadAndStoreHealthReport(config, features, now);
}

/** Clears the in-memory cache — exposed for tests. */
export function resetHealthCheckCache(): void {
  cachedReport = null;
  cacheExpiresAt = 0;
}
