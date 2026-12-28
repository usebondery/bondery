import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { MantineProvider, Notification } from "@mantine/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { closeOwningNotification } from "#Notifications/closeOwningNotification.js";
import { NotificationMessage } from "#Notifications/NotificationMessage.js";
import { successNotificationTemplate } from "#Notifications/successNotificationTemplate.js";
import { bonderyTheme } from "#theme.js";

function renderMessage(props: {
  action?: { label: string; onClick: () => void };
  description?: string;
}): string {
  return renderToStaticMarkup(
    createElement(
      MantineProvider,
      { theme: bonderyTheme },
      createElement(
        Notification,
        { title: "Anna added" },
        createElement(NotificationMessage, props),
      ),
    ),
  );
}

describe("notification message layout", () => {
  it("puts the action in the body with the copy, not as a light button", () => {
    const html = renderMessage({
      action: { label: "View person", onClick: () => undefined },
      description: "Open the new record",
    });

    assert.equal(html.includes("notificationAction"), true);
    assert.equal(html.includes("View person"), true);
    assert.equal(html.includes("Open the new record"), true);
    assert.equal(html.includes("mantine-Button-root"), false);
  });

  it("renders no empty copy slot when the title is the only text", () => {
    const html = renderMessage({});

    assert.equal(html.includes("notificationMessageCopy"), false);
    assert.equal(html.includes("notificationAction"), false);
  });

  it("keeps the action when there is no description", () => {
    const html = renderMessage({
      action: { label: "View copy", onClick: () => undefined },
    });

    assert.equal(html.includes("notificationMessageCopy"), false);
    assert.equal(html.includes("notificationAction"), true);
    assert.equal(html.includes("View copy"), true);
  });

  it("marks the close control so an action can dismiss the notification", () => {
    const payload = successNotificationTemplate({
      action: { label: "View person", onClick: () => undefined },
      reason: "elsewhere",
      title: "Anna added",
    });

    assert.equal(payload.closeButtonProps["data-notification-close"], "");
    assert.equal(payload["data-mantine-notification"], "");
  });

  it("clicks the close control of the owning notification", () => {
    let closeClicks = 0;
    const start = {
      closest() {
        return {
          querySelector() {
            return {
              click() {
                closeClicks += 1;
              },
            };
          },
        };
      },
    };

    closeOwningNotification(start as unknown as EventTarget);
    assert.equal(closeClicks, 1);
  });

  it("places the action at the inline end in the stylesheet", () => {
    const css = readFileSync(new URL("./notificationMessage.css", import.meta.url), "utf8");

    assert.equal(css.includes("justify-self: end"), true);
    assert.equal(css.includes("grid-column: 2"), true);
    assert.equal(css.includes("min-block-size: 2.75rem"), true);
    assert.equal(css.includes("var(--control-transition)"), true);
    assert.equal(css.includes("var(--mantine-color-default-border)"), true);
  });
});
