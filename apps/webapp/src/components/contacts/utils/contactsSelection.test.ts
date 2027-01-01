import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Contact } from "@bondery/schemas";
import { EMPTY_SELECTION, personIdsForRows, toggleAllRows, toggleRow } from "./contactsSelection";

const ROW_IDS = ["a", "b", "c", "d"];
const ALL_TOTAL = { ...EMPTY_SELECTION, isAllTotalSelected: true };

function toggle(selection = EMPTY_SELECTION, id = "a", shiftKey = false, totalCount = 4) {
  return toggleRow(selection, { id, rowIds: ROW_IDS, shiftKey, totalCount });
}

describe("toggleRow", () => {
  it("selects a row and clears it again", () => {
    const selected = toggle();
    assert.deepEqual([...selected.selectedIds], ["a"]);
    assert.equal(toggle(selected).selectedIds.size, 0);
  });

  it("selects every row between two clicks with Shift", () => {
    assert.deepEqual([...toggle(toggle(), "c", true).selectedIds], ["a", "b", "c"]);
  });

  it("takes one person out after Select all, and ends when nobody is left", () => {
    assert.deepEqual([...toggle(ALL_TOTAL, "b").excludedIds], ["b"]);
    assert.equal(toggle(ALL_TOTAL, "b", false, 1).isAllTotalSelected, false);
  });
});

describe("toggleAllRows", () => {
  it("selects every loaded row, then clears", () => {
    const all = toggleAllRows(EMPTY_SELECTION, ROW_IDS);
    assert.deepEqual([...all.selectedIds], ROW_IDS);
    assert.equal(toggleAllRows(all, ROW_IDS).selectedIds.size, 0);
  });

  it("selects the rows on screen when as many others are selected", () => {
    const others = { ...EMPTY_SELECTION, selectedIds: new Set(["w", "x", "y", "z"]) };
    assert.deepEqual([...toggleAllRows(others, ROW_IDS).selectedIds], ROW_IDS);
  });
});

describe("personIdsForRows", () => {
  const rows = [
    { _rowKey: "home", id: "ada" },
    { _rowKey: "work", id: "ada" },
    { id: "alan" },
  ] as unknown as Contact[];

  it("names a person with two selected addresses once", () => {
    assert.deepEqual(personIdsForRows(rows, ["work", "home", "alan"]), ["ada", "alan"]);
  });

  it("keeps a person who was selected before a search", () => {
    assert.deepEqual(personIdsForRows(rows, ["grace", "alan"]), ["grace", "alan"]);
  });
});
