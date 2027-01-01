/**
 * What is left to do after an account is deleted: a real pg-boss queue and worker against real
 * Postgres. Storage, the SMTP send and the Stripe call are replaced.
 *
 * Needs Redis and a migrated Postgres with `sql/functions.sql` applied. It runs in `test:api`.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, beforeEach, describe, it, mock } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import type { FastifyBaseLogger } from "fastify";
import Stripe from "stripe";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const { prisma } = await import("@bondery/db");
const { deleteUserWithTeardown } = await import("../lib/auth/delete-user.js");
const { provisionNewUser } = await import("../lib/auth/provision-new-user.js");
const { runUserDeleteAfter, runUserDeleteBefore } = await import("../lib/auth/teardown-user.js");
const { requireDatabaseUrl } = await import("../lib/data/database-url.js");
const { shutdownRedis } = await import("../lib/data/redis.js");
const { ACCOUNT_CLEANUP_QUEUE } = await import("../lib/jobs/account-cleanup-jobs.js");
const { getBoss, startBoss, stopBoss } = await import("../lib/jobs/boss.js");
const { ensureJobQueues } = await import("../lib/jobs/schedules.js");
const transporter = await import("../lib/notifications/transporter.js");
const { AVATARS_BUCKET, resetStorageForTests, setStorageForTests } = await import(
  "../lib/storage/get-storage.js"
);
const { configureBilling, getStripeClient } = await import("../services/billing/stripe.js");
const { registerAccountCleanupJob } = await import("../services/me/account-cleanup.js");
const { createMemoryStorage } = await import("./memory-storage.js");

const WAIT_LIMIT_MS = 30_000;

let storage: ReturnType<typeof createMemoryStorage>;
let sent: { messageId?: string; subject: string; to: string }[] = [];
let failures = { mail: 0, storage: 0, stripe: 0 };
let cancelled: string[] = [];
let stripeError: Error = new Error("stripe is down");
const lines: { level: string; text: string }[] = [];

const write =
  (level: string) =>
  (...args: unknown[]): void => {
    lines.push({ level, text: JSON.stringify(args) });
  };
const log = {
  error: write("error"),
  info: write("info"),
  warn: write("warn"),
} as unknown as FastifyBaseLogger;

/** Counts one failure down and throws while there is one left. */
function failWhileAsked(kind: keyof typeof failures, error: Error): void {
  if (failures[kind] > 0) {
    failures[kind] -= 1;
    throw error;
  }
}

async function newUser() {
  const id = randomUUID();
  const email = `cleanup-${id}@example.test`;
  await prisma.user.create({ data: { email, id, name: "Cleanup" } });
  await provisionNewUser({ email, name: "Cleanup", userId: id });
  await prisma.userSettings.update({ data: { language: "de" }, where: { userId: id } });
  await prisma.subscription.create({
    data: {
      status: "active",
      stripeCustomerId: `cus_${id}`,
      stripeSubscriptionId: `sub_${id}`,
      userId: id,
    },
  });
  await storage.put(AVATARS_BUCKET, `${id}/photo.jpg`, Buffer.from("x"), {
    contentType: "image/jpeg",
  });
  return { email, id };
}

async function openJobs(): Promise<number> {
  const [row] = await prisma.$queryRaw<{ open: number }[]>`
    SELECT count(*)::int AS open FROM pgboss.job
    WHERE name = ${ACCOUNT_CLEANUP_QUEUE} AND state IN ('created', 'retry', 'active')
  `;
  return row?.open ?? 0;
}

async function waitForJobs(): Promise<void> {
  const deadline = Date.now() + WAIT_LIMIT_MS;
  while ((await openJobs()) > 0) {
    assert.ok(Date.now() < deadline, "cleanup jobs did not finish");
    await sleep(100);
  }
}

const filesOf = (id: string) => [...storage.objects.keys()].filter((key) => key.includes(id));

describe("account cleanup", () => {
  before(async () => {
    process.env["BONDERY_PRIVATE_EMAIL_HOST"] = "127.0.0.1";
    process.env["BONDERY_PRIVATE_EMAIL_PORT"] = "1025";
    process.env["BONDERY_PRIVATE_EMAIL_USER"] = "user";
    process.env["BONDERY_PRIVATE_EMAIL_PASS"] = "secret";
    process.env["BONDERY_PRIVATE_EMAIL_ADDRESS"] = "robot@usebondery.com";
    process.env["BONDERY_PRIVATE_EMAIL_REPLY_TO"] = "team@usebondery.com";
    await startBoss(requireDatabaseUrl());
    await ensureJobQueues({ isCarddavEnabled: false });
    await getBoss().deleteAllJobs(ACCOUNT_CLEANUP_QUEUE);
    // Real retries without the backoff of minutes.
    await getBoss().updateQueue(ACCOUNT_CLEANUP_QUEUE, {
      retryBackoff: false,
      retryDelay: 0,
      retryLimit: 2,
    });
    configureBilling({ monthlyPriceId: "price", secretKey: "sk_test_unused", webhookSecret: "w" });
    const stripe = getStripeClient();
    assert.ok(stripe);
    mock.method(stripe.subscriptions, "cancel", async (id: string) => {
      failWhileAsked("stripe", stripeError);
      cancelled.push(id);
      return {};
    });
    await registerAccountCleanupJob(log);
  });

  beforeEach(() => {
    const memory = createMemoryStorage();
    storage = memory;
    setStorageForTests({
      ...memory,
      listKeys: async (bucket, prefix) => {
        failWhileAsked("storage", new Error("storage is down"));
        return memory.listKeys(bucket, prefix);
      },
    });
    sent = [];
    cancelled = [];
    failures = { mail: 0, storage: 0, stripe: 0 };
    stripeError = new Error("stripe is down");
    lines.length = 0;
    transporter.setSendRenderedEmailOverrideForTests(async (options) => {
      failWhileAsked("mail", new Error("smtp is down"));
      sent.push(options as (typeof sent)[number]);
    });
  });

  after(async () => {
    await stopBoss();
    configureBilling(null);
    transporter.setSendRenderedEmailOverrideForTests(null);
    resetStorageForTests();
    await shutdownRedis();
    await prisma.$disconnect();
  });

  it("removes the files, cancels the subscription and sends the email", async () => {
    const user = await newUser();

    await deleteUserWithTeardown(user, log);
    await waitForJobs();

    assert.equal(await prisma.user.count({ where: { id: user.id } }), 0);
    assert.deepEqual(filesOf(user.id), []);
    assert.deepEqual(cancelled, [`sub_${user.id}`]);
    assert.deepEqual(
      sent.map((mail) => mail.to),
      [user.email],
    );
    assert.ok(sent[0]?.subject.includes("gelöscht"));
  });

  it("repeats each task that fails until it works", async () => {
    const user = await newUser();
    failures = { mail: 1, storage: 1, stripe: 1 };

    await deleteUserWithTeardown(user, log);
    await waitForJobs();

    assert.deepEqual(filesOf(user.id), []);
    assert.deepEqual(cancelled, [`sub_${user.id}`]);
    assert.equal(sent.length, 1);
  });

  it("does not hold back the other tasks, and raises an error without the address", async () => {
    const user = await newUser();
    failures.mail = Number.POSITIVE_INFINITY;

    await deleteUserWithTeardown(user, log);
    await waitForJobs();

    assert.deepEqual(filesOf(user.id), []);
    assert.deepEqual(cancelled, [`sub_${user.id}`]);
    assert.ok(lines.some((line) => line.level === "error" && line.text.includes("no retry left")));
    assert.ok(lines.every((line) => !line.text.includes(user.email)));
  });

  it("accepts a subscription that Stripe no longer has", async () => {
    const user = await newUser();
    failures.stripe = 1;
    stripeError = new Stripe.errors.StripeInvalidRequestError({
      code: "resource_missing",
      message: "No such subscription",
      type: "invalid_request_error",
    });

    await deleteUserWithTeardown(user, log);
    await waitForJobs();

    assert.deepEqual(cancelled, []);
    assert.ok(lines.every((line) => line.level === "info"));
  });

  it("keeps the account when the jobs cannot be written, and the jobs only with the deletion", async () => {
    const user = await newUser();
    // Two jobs are written for real before the third one fails.
    const send = mock.method(getBoss(), "send");
    send.mock.mockImplementationOnce(async () => {
      throw new Error("queue is broken");
    }, 2);

    await assert.rejects(deleteUserWithTeardown(user, log));
    assert.equal(send.mock.callCount(), 3);
    send.mock.restore();

    assert.equal(await prisma.user.count({ where: { id: user.id } }), 1);
    assert.equal(await openJobs(), 0);
    assert.equal(filesOf(user.id).length, 1);
  });

  it("erases the address an hour after the job ends", async () => {
    const user = await newUser();
    await deleteUserWithTeardown(user, log);
    await waitForJobs();

    const rows = await prisma.$queryRaw<{ seconds: number }[]>`
      SELECT deletion_seconds AS seconds FROM pgboss.job
      WHERE name = ${ACCOUNT_CLEANUP_QUEUE} AND data->>'email' = ${user.email}
    `;
    assert.deepEqual(rows, [{ seconds: 3600 }]);
  });

  it("does the same for a deletion that Better Auth runs", async () => {
    const user = await newUser();

    await runUserDeleteBefore(user);
    await prisma.user.delete({ where: { id: user.id } });
    await runUserDeleteAfter(user);
    await waitForJobs();

    assert.deepEqual(filesOf(user.id), []);
    assert.deepEqual(cancelled, [`sub_${user.id}`]);
    assert.equal(sent.length, 1);
  });
});
