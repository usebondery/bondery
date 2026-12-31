import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { createLongPress } from "#DataTable/longPress.js";

const HOLD_MS = 500;

function press(isTouch = true) {
  const longPress = createLongPress();
  const onHold = mock.fn();
  longPress.start({ isTouch, onHold, x: 100, y: 100 });
  return { longPress, onHold };
}

describe("createLongPress", () => {
  beforeEach(() => mock.timers.enable({ apis: ["setTimeout"] }));
  afterEach(() => mock.timers.reset());

  it("selects while the finger is still down, and swallows the click that follows once", () => {
    const { longPress, onHold } = press();
    mock.timers.tick(HOLD_MS);
    assert.equal(onHold.mock.callCount(), 1);
    longPress.cancel();
    assert.equal(longPress.consumeClick(), true);
    assert.equal(longPress.consumeClick(), false);
  });

  it("lets a short tap through", () => {
    const { longPress, onHold } = press();
    mock.timers.tick(HOLD_MS - 1);
    longPress.cancel();
    mock.timers.tick(HOLD_MS);
    assert.equal(onHold.mock.callCount(), 0);
    assert.equal(longPress.consumeClick(), false);
  });

  it("does nothing when the press turns into a scroll", () => {
    const { longPress, onHold } = press();
    longPress.move(100, 111);
    mock.timers.tick(HOLD_MS);
    assert.equal(onHold.mock.callCount(), 0);
  });

  it("allows for a finger that is not fully still", () => {
    const { longPress, onHold } = press();
    longPress.move(104, 104);
    mock.timers.tick(HOLD_MS);
    assert.equal(onHold.mock.callCount(), 1);
  });

  it("selects once when the link menu of Android comes before the timer", () => {
    const { longPress, onHold } = press();
    assert.equal(longPress.claimContextMenu(), true);
    mock.timers.tick(HOLD_MS);
    assert.equal(onHold.mock.callCount(), 1);
  });

  it("selects once when the link menu of Android comes after the timer", () => {
    const { longPress, onHold } = press();
    mock.timers.tick(HOLD_MS);
    assert.equal(longPress.claimContextMenu(), true);
    assert.equal(onHold.mock.callCount(), 1);
  });

  it("leaves the menu of a mouse alone", () => {
    const { longPress, onHold } = press(false);
    assert.equal(longPress.claimContextMenu(), false);
    assert.equal(onHold.mock.callCount(), 0);
  });

  it("forgets a hold without a click when the next press starts", () => {
    const { longPress } = press();
    mock.timers.tick(HOLD_MS);
    longPress.start({ isTouch: true, onHold: mock.fn(), x: 0, y: 0 });
    assert.equal(longPress.consumeClick(), false);
  });
});
