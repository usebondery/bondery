import assert from "node:assert/strict";
import { type AddressInfo, createServer } from "node:net";
import { describe, it } from "node:test";
import {
  getRedisCommands,
  getRedisSubscriber,
  requireRedisCommands,
  resetRedisClientsForTests,
  shutdownRedis,
} from "./redis.js";

const COMMAND_TIMED_OUT_PATTERN = /timed out/iu;
const BONDERY_PRIVATE_REDIS_URL_MUST_BE_SET_PATTERN = /BONDERY_PRIVATE_REDIS_URL must be set/u;

describe("redis command deadline", () => {
  it("rejects a command when the server accepts the connection and never replies", async () => {
    const server = createServer(() => undefined);
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", resolve);
    });
    const { port } = server.address() as AddressInfo;
    resetRedisClientsForTests();

    try {
      const commands = requireRedisCommands(`redis://127.0.0.1:${port}`);
      commands.on("error", () => undefined);
      await assert.rejects(commands.get("key"), COMMAND_TIMED_OUT_PATTERN);
    } finally {
      resetRedisClientsForTests();
      server.close();
    }
  });
});

describe("redis shared clients", () => {
  it("returns undefined when BONDERY_PRIVATE_REDIS_URL is unset", () => {
    const previous = process.env["BONDERY_PRIVATE_REDIS_URL"];
    delete process.env["BONDERY_PRIVATE_REDIS_URL"];
    resetRedisClientsForTests();

    try {
      assert.equal(getRedisCommands(), undefined);
      assert.equal(getRedisSubscriber(), undefined);
    } finally {
      if (previous === undefined) {
        delete process.env["BONDERY_PRIVATE_REDIS_URL"];
      } else {
        process.env["BONDERY_PRIVATE_REDIS_URL"] = previous;
      }
      resetRedisClientsForTests();
    }
  });

  it("requireRedisCommands throws when BONDERY_PRIVATE_REDIS_URL is unset", () => {
    const previous = process.env["BONDERY_PRIVATE_REDIS_URL"];
    delete process.env["BONDERY_PRIVATE_REDIS_URL"];
    resetRedisClientsForTests();

    try {
      assert.throws(() => requireRedisCommands(), BONDERY_PRIVATE_REDIS_URL_MUST_BE_SET_PATTERN);
    } finally {
      if (previous === undefined) {
        delete process.env["BONDERY_PRIVATE_REDIS_URL"];
      } else {
        process.env["BONDERY_PRIVATE_REDIS_URL"] = previous;
      }
      resetRedisClientsForTests();
    }
  });

  it("shutdownRedis is idempotent without open connections", async () => {
    resetRedisClientsForTests();
    await assert.doesNotReject(async () => {
      await shutdownRedis();
      await shutdownRedis();
    });
  });
});
