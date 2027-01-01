import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type PendingMutationRow, parseStoredMutation } from "./stored-mutation.ts";

const ROW: PendingMutationRow = {
  base_updated_at: "2026-01-01T00:00:00+00:00",
  client_sequence: 4,
  entity_id: "019b76da-a800-7c5f-8f3e-3b1c2d4e5f60",
  id: "019b76da-a800-7c5f-8f3e-3b1c2d4e5f61",
  mutation_type: "tag.update",
  payload_json: '{"label":"Friends"}',
};

describe("parseStoredMutation", () => {
  it("reads a queued change", () => {
    assert.deepEqual(parseStoredMutation(ROW), {
      baseUpdatedAt: "2026-01-01T00:00:00.000Z",
      clientSequence: 4,
      entityId: ROW.entity_id,
      id: ROW.id,
      payload: { label: "Friends" },
      type: "tag.update",
    });
  });

  it("gives null for a change that the API refuses", () => {
    for (const bad of [
      { payload_json: "{" },
      { payload_json: "[]" },
      { payload_json: '{"label":7}' },
      { mutation_type: "tag.rename" },
      { entity_id: null },
      { id: "not-a-uuid" },
    ]) {
      assert.equal(parseStoredMutation({ ...ROW, ...bad }), null, JSON.stringify(bad));
    }
  });
});
