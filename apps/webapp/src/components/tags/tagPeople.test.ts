import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import { diffTagPeople, rebaseTagPeople, saveTagThenPeople } from "./tagPeople";

const tag = { id: "tag-1" };

describe("saveTagThenPeople", () => {
  it("reports a failed people save and keeps the saved tag", async () => {
    const result = await saveTagThenPeople({
      savePeople: () => Promise.reject(new Error("offline")),
      saveTag: async () => tag,
    });
    assert.deepEqual(result, { arePeopleSaved: false, tag });
  });

  it("throws the tag error and does not touch the people", async () => {
    const conflict = new Error("tag_label_exists");
    const savePeople = mock.fn(async () => undefined);
    await assert.rejects(
      saveTagThenPeople({ savePeople, saveTag: () => Promise.reject(conflict) }),
      conflict,
    );
    assert.equal(savePeople.mock.callCount(), 0);
  });

  it("reports success when both are saved", async () => {
    const result = await saveTagThenPeople({
      savePeople: async () => undefined,
      saveTag: async () => tag,
    });
    assert.equal(result.arePeopleSaved, true);
  });
});

describe("tag people selection", () => {
  it("takes the first server list as the selection", () => {
    assert.deepEqual(rebaseTagPeople({ saved: [], selected: [] }, ["a", "b"]), {
      saved: ["a", "b"],
      selected: ["a", "b"],
    });
  });

  it("keeps unsaved edits when the same list loads again, so a retry still saves them", () => {
    const next = rebaseTagPeople({ saved: ["a"], selected: ["b"] }, ["a"]);
    assert.deepEqual(diffTagPeople(next), { toAdd: ["b"], toRemove: ["a"] });
  });

  it("retries only the remove when the add already landed", () => {
    const next = rebaseTagPeople({ saved: ["a"], selected: ["b"] }, ["a", "b"]);
    assert.deepEqual(diffTagPeople(next), { toAdd: [], toRemove: ["a"] });
  });

  it("does not remove a person that another session added", () => {
    const next = rebaseTagPeople({ saved: ["a"], selected: ["a", "b"] }, ["a", "c"]);
    assert.deepEqual(diffTagPeople(next), { toAdd: ["b"], toRemove: [] });
  });
});
