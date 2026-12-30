import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { notifications, notificationsStore } from "@mantine/notifications";
import { copyWithNotification } from "./copyWithNotification";

const realNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");

function setClipboard(writeText?: (text: string) => Promise<void>) {
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: writeText ? { clipboard: { writeText } } : {},
  });
}

async function copyAndReadColors(): Promise<unknown[]> {
  await copyWithNotification({
    errorDescription: "Select the text",
    errorTitle: "Couldn't copy the email address",
    successTitle: "Email address copied",
    text: "anna@example.com",
  });
  return notificationsStore.getState().notifications.map((item) => item.color);
}

afterEach(() => {
  notifications.clean();
  if (realNavigator) {
    Object.defineProperty(globalThis, "navigator", realNavigator);
  }
});

describe("copyWithNotification", () => {
  it("reports success only after the text is written", async () => {
    let written = "";
    setClipboard(async (text) => {
      written = text;
      assert.equal(notificationsStore.getState().notifications.length, 0);
    });
    assert.deepEqual(await copyAndReadColors(), ["green"]);
    assert.equal(written, "anna@example.com");
  });

  it("reports only an error when the browser rejects the write", async () => {
    setClipboard(() => Promise.reject(new Error("denied")));
    assert.deepEqual(await copyAndReadColors(), ["red"]);
  });

  it("reports only an error when the page has no clipboard", async () => {
    setClipboard();
    assert.deepEqual(await copyAndReadColors(), ["red"]);
  });
});
