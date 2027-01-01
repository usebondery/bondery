import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { describe, it } from "node:test";
import type { Redis } from "ioredis";
import { RedisSyncWakeBus } from "./redis-bus.js";

const CHANNEL = "sync:wake";
const EVENT = { affectedTables: ["people"], serverSequence: 7 };

/** A subscriber that is connected, so a test can emit the messages of Redis on it. */
function connectedRedis(): Redis {
  const client = Object.assign(new EventEmitter(), {
    status: "ready",
    subscribe: async () => 1,
  });
  return client as unknown as Redis;
}

async function received(message: string) {
  const subscriber = connectedRedis();
  const bus = new RedisSyncWakeBus(connectedRedis(), subscriber);
  const events: unknown[] = [];
  await bus.start((userId, event) => {
    events.push({ event, userId });
  });
  subscriber.emit("message", CHANNEL, message);
  return events;
}

describe("redis sync wake bus", () => {
  it("passes on a wake", async () => {
    const message = { event: EVENT, userId: "user-1" };
    assert.deepEqual(await received(JSON.stringify(message)), [message]);
  });

  it("ignores a message of another shape", async () => {
    for (const message of [
      "{",
      "null",
      JSON.stringify({ event: EVENT }),
      JSON.stringify({ event: { ...EVENT, serverSequence: "7" }, userId: "user-1" }),
      JSON.stringify({ event: { ...EVENT, affectedTables: "people" }, userId: "user-1" }),
    ]) {
      assert.deepEqual(await received(message), [], message);
    }
  });
});
