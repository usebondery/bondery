/**
 * Every API input moves the legacy year 1904 to 1604 (ADR 0042). The route test needs a migrated
 * Postgres and mounts the important-date routes on a bare Fastify with a fixed session user.
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { importantDateSchema } from "@bondery/schemas";
import { contactReplaceImportantDatesPayloadSchema } from "@bondery/schemas/sync";
import Fastify, { type FastifyInstance } from "fastify";
import { serializerCompiler, validatorCompiler } from "fastify-zod-openapi";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const LEGACY = [{ date: "1904-04-23", id: randomUUID(), type: "birthday" }];

describe("important date input", () => {
  const userId = randomUUID();
  const personId = randomUUID();
  let app: FastifyInstance;

  before(async () => {
    const { registerContactImportantDateRoutes } = await import(
      "../routes/contacts/important-dates/index.js"
    );
    await prisma.user.create({ data: { email: `dates-${userId}@example.test`, id: userId } });
    await prisma.people.create({ data: { firstName: "Ada", id: personId, userId } });

    app = Fastify();
    app.setValidatorCompiler(validatorCompiler);
    app.setSerializerCompiler(serializerCompiler);
    app.decorateRequest("authUser", null);
    app.addHook("onRequest", async (request) => {
      request.authUser = { email: "dates@example.test", id: userId };
    });
    registerContactImportantDateRoutes(app);
    await app.ready();
  });

  after(async () => {
    await app.close();
    await prisma.user.deleteMany({ where: { id: userId } });
  });

  it("answers and stores 1604 for a PUT with 1904", async () => {
    const response = await app.inject({
      method: "PUT",
      payload: { dates: LEGACY },
      url: `/${personId}/important-dates`,
    });

    assert.equal(response.statusCode, 200, response.body);
    assert.equal(response.json<{ dates: { date: string }[] }>().dates[0]?.date, "1604-04-23");
    const stored = await prisma.peopleImportantDate.findMany({ where: { personId } });
    assert.deepEqual(
      stored.map((row) => row.date.toISOString().slice(0, 10)),
      ["1604-04-23"],
    );
  });

  it("maps the sync push payload", () => {
    const payload = contactReplaceImportantDatesPayloadSchema.parse({ dates: LEGACY });
    assert.equal(payload.dates[0]?.date, "1604-04-23");
  });

  it("maps the assistant and MCP tool input", async () => {
    const { updateImportantDatesInputSchema } = await import(
      "../services/assistant-tools/important-dates.js"
    );
    const input = updateImportantDatesInputSchema.parse({ dates: LEGACY, personId });
    assert.equal(input.dates[0]?.date, "1604-04-23");
  });

  it("does not change a date in a response", () => {
    const row = {
      createdAt: "2026-01-01T00:00:00.000Z",
      date: "1904-04-23",
      id: randomUUID(),
      note: null,
      notifyDaysBefore: null,
      notifyOn: null,
      personId,
      type: "birthday",
      updatedAt: "2026-01-01T00:00:00.000Z",
      userId,
    };
    assert.equal(importantDateSchema.parse(row).date, "1904-04-23");
  });
});
