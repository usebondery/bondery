import assert from "node:assert/strict";
import { test as it } from "node:test";
import {
  BRIDGE_PEOPLE_SEARCH_MAX_LENGTH,
  bridgeSyncedPeopleQuerySchema,
  bridgeSyncedPersonSchema,
} from "#bridge/synced-person.js";

const PERSON = {
  added: true,
  avatar: null,
  firstName: "Ada",
  headline: null,
  id: "0192f0c1-2b3c-7def-8a01-23456789abcd",
  lastName: null,
  profile: null,
  syncedAt: "2026-12-26T02:14:00.000Z",
};

it("accepts a person whose profile no run tried to read", () => {
  assert.deepEqual(bridgeSyncedPersonSchema.parse(PERSON), PERSON);
});

it("rejects a profile result it does not know", () => {
  assert.equal(
    bridgeSyncedPersonSchema.safeParse({ ...PERSON, profile: "skipped" }).success,
    false,
  );
});

it("trims the search text and limits its length", () => {
  assert.equal(bridgeSyncedPeopleQuerySchema.parse({ search: "  Ada " }).search, "Ada");
  const tooLong = "a".repeat(BRIDGE_PEOPLE_SEARCH_MAX_LENGTH + 1);
  assert.equal(bridgeSyncedPeopleQuerySchema.safeParse({ search: tooLong }).success, false);
});
