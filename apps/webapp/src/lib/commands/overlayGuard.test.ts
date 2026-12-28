import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hasVisibleAriaModal, type OverlayNode } from "./overlayGuard.js";

function rootWith(nodes: OverlayNode[]) {
  return {
    querySelectorAll: (selector: string) => {
      assert.equal(selector, '[aria-modal="true"]');
      return nodes;
    },
  };
}

function node(visible: boolean): OverlayNode {
  return {
    checkVisibility: () => visible,
  };
}

describe("hasVisibleAriaModal", () => {
  it("is false when no dialog is present", () => {
    assert.equal(hasVisibleAriaModal(rootWith([])), false);
  });

  it("is true when an open dialog is visible", () => {
    assert.equal(hasVisibleAriaModal(rootWith([node(true)])), true);
  });

  it("is false when a keepMounted dialog is hidden", () => {
    assert.equal(hasVisibleAriaModal(rootWith([node(false)])), false);
  });

  it("is true when one of several dialogs is visible", () => {
    assert.equal(hasVisibleAriaModal(rootWith([node(false), node(true)])), true);
  });
});
