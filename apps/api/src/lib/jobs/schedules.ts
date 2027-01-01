import type { FastifyBaseLogger } from "fastify";
import {
  lookUpAddressPins,
  sweepAddressPins,
} from "../../domains/contacts/address-pins/look-up.js";
import { runCarddavFirstBuild } from "../carddav/first-build.js";
import { runCarddavNightly } from "../carddav/nightly.js";
import { runOrphanedFileSweep } from "../storage/orphan-sweep.js";
import {
  ADDRESS_PIN_QUEUE,
  ADDRESS_PIN_QUEUE_OPTIONS,
  ADDRESS_PIN_SWEEP_CRON,
  ADDRESS_PIN_SWEEP_QUEUE,
  type AddressPinPayload,
} from "./address-pin-jobs.js";
import { getBoss } from "./boss.js";
import {
  CARDDAV_FIRST_BUILD_QUEUE,
  CARDDAV_RECONCILE_FULL_CRON,
  CARDDAV_RECONCILE_FULL_QUEUE,
  type CarddavFirstBuildPayload,
} from "./carddav-jobs.js";
import {
  HOURLY_REMINDER_QUEUE,
  USER_REMINDER_QUEUE,
  USER_REMINDER_QUEUE_OPTIONS,
} from "./reminder-jobs.js";
import {
  runEnrichQueueCleanup,
  runIdempotencyKeyCleanup,
  runReviewerAccessSweep,
  runTlsCertificateCheck,
} from "./workers.js";

const ENRICH_CLEANUP_QUEUE = "enrich-queue-cleanup";
const IDEMPOTENCY_CLEANUP_QUEUE = "idempotency-key-cleanup";
const REVIEWER_ACCESS_SWEEP_QUEUE = "reviewer-access-sweep";
const ORPHANED_FILE_SWEEP_QUEUE = "orphaned-file-sweep";
const TLS_CERTIFICATE_QUEUE = "tls-certificate-check";

const JOB_QUEUES = [
  ADDRESS_PIN_SWEEP_QUEUE,
  HOURLY_REMINDER_QUEUE,
  ENRICH_CLEANUP_QUEUE,
  IDEMPOTENCY_CLEANUP_QUEUE,
  REVIEWER_ACCESS_SWEEP_QUEUE,
  ORPHANED_FILE_SWEEP_QUEUE,
  TLS_CERTIFICATE_QUEUE,
] as const;

/** Deployment switches that decide which optional job groups run. */
export interface JobOptions {
  /** The `carddav` feature switch. Off registers no CardDAV queue, worker or schedule. */
  isCarddavEnabled: boolean;
}

/** pg-boss requires queues to exist before workers or schedules attach. */
export async function ensureJobQueues(options: JobOptions): Promise<void> {
  const boss = getBoss();
  for (const queue of JOB_QUEUES) {
    await boss.createQueue(queue);
  }
  await boss.createQueue(USER_REMINDER_QUEUE, USER_REMINDER_QUEUE_OPTIONS);
  await boss.createQueue(ADDRESS_PIN_QUEUE, ADDRESS_PIN_QUEUE_OPTIONS);
  if (options.isCarddavEnabled) {
    // One queued or active build per user (singletonKey). A failed build retries with backoff.
    await boss.createQueue(CARDDAV_FIRST_BUILD_QUEUE, {
      policy: "exclusive",
      retryBackoff: true,
      retryDelay: 30,
      retryLimit: 3,
    });
    await boss.createQueue(CARDDAV_RECONCILE_FULL_QUEUE);
  }
}

export async function registerJobWorkers(
  log: FastifyBaseLogger,
  options: JobOptions,
): Promise<void> {
  const boss = getBoss();

  await boss.work(ENRICH_CLEANUP_QUEUE, async () => {
    log.info("Running enrich queue cleanup job");
    await runEnrichQueueCleanup(log);
  });

  await boss.work(IDEMPOTENCY_CLEANUP_QUEUE, async () => {
    log.info("Running idempotency key cleanup job");
    await runIdempotencyKeyCleanup(log);
  });

  await boss.work(REVIEWER_ACCESS_SWEEP_QUEUE, async () => {
    log.info("Running reviewer access sweep job");
    await runReviewerAccessSweep(log);
  });

  await boss.work(ORPHANED_FILE_SWEEP_QUEUE, async () => {
    await runOrphanedFileSweep(log);
  });

  await boss.work(TLS_CERTIFICATE_QUEUE, async () => {
    await runTlsCertificateCheck(log);
  });

  // Two users at a time, so one large import does not hold up everybody else.
  await boss.work<AddressPinPayload>(ADDRESS_PIN_QUEUE, { localConcurrency: 2 }, async (jobs) => {
    for (const job of jobs) {
      await lookUpAddressPins(job.data.userId, log);
    }
  });

  await boss.work(ADDRESS_PIN_SWEEP_QUEUE, async () => {
    await sweepAddressPins();
  });

  if (options.isCarddavEnabled) {
    await boss.work<CarddavFirstBuildPayload>(CARDDAV_FIRST_BUILD_QUEUE, async (jobs) => {
      for (const job of jobs) {
        await runCarddavFirstBuild(job.data.userId, log);
      }
    });

    await boss.work(CARDDAV_RECONCILE_FULL_QUEUE, async () => {
      await runCarddavNightly(log);
    });
  }
}

export async function registerJobSchedules(
  log: FastifyBaseLogger,
  options: JobOptions,
): Promise<void> {
  const boss = getBoss();

  // Hourly reminder digests (pg-boss replaces legacy pg_cron)
  await boss.schedule(HOURLY_REMINDER_QUEUE, "0 * * * *", {}, { tz: "UTC" });

  // Map pin lookups that are due: after an outage, a restart or a missed wake
  await boss.schedule(ADDRESS_PIN_SWEEP_QUEUE, ADDRESS_PIN_SWEEP_CRON, {}, { tz: "UTC" });

  // Nightly enrich-queue cleanup at 02:30 UTC
  await boss.schedule(ENRICH_CLEANUP_QUEUE, "30 2 * * *", {}, { tz: "UTC" });

  // Nightly idempotency-key cleanup at 02:45 UTC
  await boss.schedule(IDEMPOTENCY_CLEANUP_QUEUE, "45 2 * * *", {}, { tz: "UTC" });

  // Nightly reviewer-access sweep at 03:15 UTC — bans ended grants
  await boss.schedule(REVIEWER_ACCESS_SWEEP_QUEUE, "15 3 * * *", {}, { tz: "UTC" });

  // Daily Postgres and object storage certificate expiry check at 03:30 UTC
  await boss.schedule(TLS_CERTIFICATE_QUEUE, "30 3 * * *", {}, { tz: "UTC" });

  // Nightly removal of stored files that no contact uses, at 04:20 UTC
  await boss.schedule(ORPHANED_FILE_SWEEP_QUEUE, "20 4 * * *", {}, { tz: "UTC" });

  if (options.isCarddavEnabled) {
    await boss.schedule(
      CARDDAV_RECONCILE_FULL_QUEUE,
      CARDDAV_RECONCILE_FULL_CRON,
      {},
      { tz: "UTC" },
    );
  }

  log.info({ queues: [...JOB_QUEUES] }, "pg-boss schedules registered");
}
