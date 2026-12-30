/**
 * Chat message writes and settings upserts. Needs a migrated Postgres.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import type { DomainContext } from "../domains/_shared/context.js";
import { provisionNewUser } from "../lib/auth/provision-new-user.js";
import { persistAssistantChatMessage, persistUserChatMessage } from "../services/chat/sessions.js";
import { ensureDefaultSettings, updateUserSettings } from "../services/me/settings.js";
import { assertSyncLogMatchesBootstrap } from "./assert-sync-log-matches-bootstrap.js";
import { failingDb } from "./failing-db.js";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const userIds: string[] = [];

async function newUser(): Promise<DomainContext> {
  const id = randomUUID();
  const email = `chat-settings-${id}@example.test`;
  await prisma.user.create({ data: { email, id, name: "Chat Settings" } });
  userIds.push(id);
  return { user: { email, id } };
}

after(async () => {
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
});

describe("chat writes are atomic", () => {
  it("leaves the session time unchanged when the message insert fails", async () => {
    const ctx = await newUser();
    const session = await prisma.chatSession.create({ data: { userId: ctx.user.id } });
    const before = session.updatedAt;

    await persistUserChatMessage({ ...ctx, db: failingDb("chatMessage", "create") }, session.id, {
      id: "m1",
      parts: [{ text: "hello", type: "text" }],
      role: "user",
    });

    const updated = await prisma.chatSession.findUniqueOrThrow({ where: { id: session.id } });
    assert.equal(updated.updatedAt.getTime(), before.getTime());
    assert.equal(await prisma.chatMessage.count({ where: { sessionId: session.id } }), 0);
  });

  it("leaves the session time unchanged when the assistant insert fails", async () => {
    const ctx = await newUser();
    const session = await prisma.chatSession.create({ data: { userId: ctx.user.id } });
    const before = session.updatedAt;

    await persistAssistantChatMessage(
      { ...ctx, db: failingDb("chatMessage", "create") },
      session.id,
      { status: "complete", text: "hello" },
    );

    const updated = await prisma.chatSession.findUniqueOrThrow({ where: { id: session.id } });
    assert.equal(updated.updatedAt.getTime(), before.getTime());
    assert.equal(await prisma.chatMessage.count({ where: { sessionId: session.id } }), 0);
  });
});

describe("settings writes are safe to repeat", () => {
  it("lets two parallel first requests create one settings row", async () => {
    const ctx = await newUser();
    const [first, second] = await Promise.all([
      ensureDefaultSettings(ctx),
      ensureDefaultSettings(ctx),
    ]);
    assert.equal(first.userId, ctx.user.id);
    assert.equal(second.userId, ctx.user.id);
    assert.equal(await prisma.userSettings.count({ where: { userId: ctx.user.id } }), 1);
    assert.equal(first.timezone, "UTC");
    assert.equal(first.reminderSendHour, "08:00:00");
  });

  it("gives an account whose signup stopped its settings and its own contact", async () => {
    const ctx = await newUser();
    await Promise.all([ensureDefaultSettings(ctx), ensureDefaultSettings(ctx)]);

    const { id: userId } = ctx.user;
    const people = await prisma.people.findMany({ where: { userId } });
    assert.deepEqual(
      people.map((row) => [row.id, row.myself]),
      [[userId, true]],
    );
    await assertSyncLogMatchesBootstrap(userId);
  });

  for (const [step, model] of [
    ["the settings", "userSettings"],
    ["the own contact", "people"],
    ["the sync log", "syncChangeLog"],
  ] as const) {
    it(`creates neither the settings nor the own contact when ${step} cannot be saved`, async () => {
      const ctx = await newUser();
      const { id: userId } = ctx.user;
      await assert.rejects(provisionNewUser({ db: failingDb(model, "createMany"), userId }));
      assert.equal(await prisma.userSettings.count({ where: { userId } }), 0);
      assert.equal(await prisma.people.count({ where: { userId } }), 0);

      assert.deepEqual(await provisionNewUser({ name: "Ada Lovelace", userId }), {
        settingsCreated: true,
      });
      assert.deepEqual(await provisionNewUser({ name: "Ada Lovelace", userId }), {
        settingsCreated: false,
      });
      assert.equal(await prisma.people.count({ where: { userId } }), 1);
    });
  }

  it("lets two parallel first updates create one settings row", async () => {
    const ctx = await newUser();
    const [first, second] = await Promise.all([
      updateUserSettings(ctx, { timezone: "Europe/Prague" }),
      updateUserSettings(ctx, { language: "en" }),
    ]);
    assert.equal(first.success, true);
    assert.equal(second.success, true);
    assert.equal(await prisma.userSettings.count({ where: { userId: ctx.user.id } }), 1);
  });
});
