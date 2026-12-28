import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getCommandPageContext,
  registerCommandPageContext,
  unregisterCommandPageContext,
} from "./context.js";

describe("command page context", () => {
  it("is used while registered and gone after unregister", () => {
    const slot = {
      current: {
        logInteraction: { initialParticipantIds: ["person-1"] },
      },
    };
    assert.deepEqual(getCommandPageContext(), {});
    registerCommandPageContext(slot);
    assert.deepEqual(getCommandPageContext().logInteraction?.initialParticipantIds, ["person-1"]);
    unregisterCommandPageContext(slot);
    assert.deepEqual(getCommandPageContext(), {});
  });

  it("reads the updated value after the page changes the slot", () => {
    const slot = {
      current: {
        logInteraction: { initialParticipantIds: ["old"] },
      },
    };
    registerCommandPageContext(slot);
    slot.current = { logInteraction: { initialParticipantIds: ["new"] } };
    assert.deepEqual(getCommandPageContext().logInteraction?.initialParticipantIds, ["new"]);
    unregisterCommandPageContext(slot);
  });

  it("returns the latest nested page after the inner page unmounts", () => {
    const outer = { current: { logInteraction: { initialParticipantIds: ["outer"] } } };
    const inner = { current: { logInteraction: { initialParticipantIds: ["inner"] } } };
    registerCommandPageContext(outer);
    registerCommandPageContext(inner);
    assert.deepEqual(getCommandPageContext().logInteraction?.initialParticipantIds, ["inner"]);
    unregisterCommandPageContext(inner);
    assert.deepEqual(getCommandPageContext().logInteraction?.initialParticipantIds, ["outer"]);
    unregisterCommandPageContext(outer);
    assert.deepEqual(getCommandPageContext(), {});
  });
});
