import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MantineProvider } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { createElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NotificationMessage } from "#Notifications/NotificationMessage.js";
import { successNotificationTemplate } from "#Notifications/successNotificationTemplate.js";
import { bonderyTheme } from "#theme.js";

function findOnClick(root: ReactNode): (() => void) | undefined {
  const pending: ReactNode[] = [root];
  while (pending.length > 0) {
    const node = pending.pop();
    if (!node || typeof node !== "object" || !("props" in node)) {
      continue;
    }
    const element = node as ReactElement<{ children?: ReactNode; onClick?: () => void }>;
    if (typeof element.props.onClick === "function") {
      return element.props.onClick;
    }
    if (Array.isArray(element.props.children)) {
      pending.push(...element.props.children);
    } else if (element.props.children) {
      pending.push(element.props.children);
    }
  }
  return undefined;
}

const ACTION_TOAST_ID = ["toast", "action"].join("-");
const OVERFLOW_WRAP = /overflow-wrap/u;

describe("notification message layout", () => {
  it("renders a Mantine Button for the action", () => {
    const html = renderToStaticMarkup(
      createElement(
        MantineProvider,
        { theme: bonderyTheme },
        createElement(NotificationMessage, {
          action: { label: "View person", onClick: () => undefined },
          description: "Open the new record",
          id: ACTION_TOAST_ID,
          title: "Anna added",
        }),
      ),
    );

    assert.equal(html.includes("mantine-Button-root"), true);
    assert.equal(html.includes("mantine-Flex-root"), true);
    assert.equal(html.includes("notificationAction"), true);
    assert.match(html, OVERFLOW_WRAP);
    assert.equal(html.includes("View person"), true);
    assert.equal(html.includes("Open the new record"), true);
    assert.equal(html.includes("Anna added"), true);
  });

  it("wraps a long word in the title", () => {
    const longWord = "A".repeat(80);
    const html = renderToStaticMarkup(
      createElement(
        MantineProvider,
        { theme: bonderyTheme },
        createElement(NotificationMessage, {
          action: { label: "View person", onClick: () => undefined },
          id: ACTION_TOAST_ID,
          title: longWord,
        }),
      ),
    );

    assert.equal(html.includes(longWord), true);
    assert.match(html, OVERFLOW_WRAP);
  });

  it("runs onClick and hides that id", () => {
    const hidden: string[] = [];
    const originalHide = notifications.hide;
    notifications.hide = (id) => {
      hidden.push(id);
    };

    let clicks = 0;
    const payload = successNotificationTemplate({
      action: {
        label: "View person",
        onClick: () => {
          clicks += 1;
        },
      },
      id: ACTION_TOAST_ID,
      reason: "elsewhere",
      title: "Anna added",
    });

    try {
      const element = payload.message as ReactElement<{
        action: { label: string; onClick: () => void };
        id: string;
        title: string;
      }>;
      assert.equal(element.type, NotificationMessage);
      const tree = NotificationMessage(element.props);
      const onClick = findOnClick(tree);
      assert.equal(typeof onClick, "function");
      onClick?.();
      assert.equal(clicks, 1);
      assert.deepEqual(hidden, [ACTION_TOAST_ID]);
    } finally {
      notifications.hide = originalHide;
    }
  });
});
