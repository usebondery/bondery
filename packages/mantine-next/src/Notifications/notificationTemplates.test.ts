import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isValidElement, type ReactElement } from "react";
import { errorNotificationTemplate } from "#Notifications/errorNotificationTemplate.js";
import { informationNotificationTemplate } from "#Notifications/informationNotificationTemplate.js";
import { loadingNotificationTemplate } from "#Notifications/loadingNotificationTemplate.js";
import { NotificationMessage } from "#Notifications/NotificationMessage.js";
import {
  ACTION_NOTIFICATION_AUTO_CLOSE_MS,
  BONDERY_NOTIFICATIONS_PROPS,
} from "#Notifications/notificationsProps.js";
import { statusNotificationTemplate } from "#Notifications/statusNotificationTemplate.js";
import { successNotificationTemplate } from "#Notifications/successNotificationTemplate.js";
import { warningNotificationTemplate } from "#Notifications/warningNotificationTemplate.js";

const COPY = { description: "Body", title: "Title" };
const ELSEWHERE = {
  action: { label: "View person", onClick: () => undefined },
  reason: "elsewhere" as const,
  title: "Anna added",
};
const INVISIBLE = { reason: "invisible" as const, title: "Link copied" };
const LONG_RUNNING = { reason: "long-running" as const, title: "Import finished" };

describe("notification templates and auto-close", () => {
  it("never closes a loading notification by itself", () => {
    const payload = loadingNotificationTemplate(COPY);
    assert.equal(payload.loading, true);
    assert.equal(payload.autoClose, false);
    assert.equal(typeof payload.id, "string");
    assert.ok(payload.id.length > 0);
  });

  it("closes every other template after the shared time", () => {
    const payloads = [
      successNotificationTemplate(INVISIBLE),
      errorNotificationTemplate(COPY),
      warningNotificationTemplate(COPY),
      informationNotificationTemplate(COPY),
    ];
    for (const payload of payloads) {
      assert.equal(payload.loading, false);
      assert.equal(payload.autoClose, BONDERY_NOTIFICATIONS_PROPS.autoClose);
    }
  });

  it("gives a status notification a close button only on request", () => {
    const status = { id: "pins", message: "128 / 430", title: "Adding map pins" };
    assert.equal(statusNotificationTemplate(status).withCloseButton, false);
    const waiting = statusNotificationTemplate({ ...status, color: "gray", isClosable: true });
    assert.equal(waiting.withCloseButton, true);
    assert.equal(waiting.autoClose, false);
  });

  it("closes a status notification by itself only when the work ended", () => {
    const result = statusNotificationTemplate({
      id: "pins",
      isResult: true,
      message: "",
      title: "Added 430 map pins",
    });
    assert.equal(result.withCloseButton, true);
    assert.equal(result.autoClose, ACTION_NOTIFICATION_AUTO_CLOSE_MS);
  });

  it("gives an elsewhere success notification a longer time", () => {
    const payload = successNotificationTemplate(ELSEWHERE);
    assert.equal(payload.autoClose, ACTION_NOTIFICATION_AUTO_CLOSE_MS);
    assert.ok(ACTION_NOTIFICATION_AUTO_CLOSE_MS > BONDERY_NOTIFICATIONS_PROPS.autoClose);
  });

  it("gives a long-running success notification the default time when it has no action", () => {
    const payload = successNotificationTemplate(LONG_RUNNING);
    assert.equal(payload.autoClose, BONDERY_NOTIFICATIONS_PROPS.autoClose);
  });

  it("gives a long-running success notification a longer time when it has an action", () => {
    const payload = successNotificationTemplate({
      action: { label: "View file", onClick: () => undefined },
      reason: "long-running",
      title: LONG_RUNNING.title,
    });
    assert.equal(payload.autoClose, ACTION_NOTIFICATION_AUTO_CLOSE_MS);
  });

  it("passes title and message straight to Mantine when there is no action", () => {
    const payload = successNotificationTemplate(INVISIBLE);
    assert.equal(payload.title, "Link copied");
    assert.equal(payload.message, "");
  });

  it("passes an optional description as the Mantine message when there is no action", () => {
    const payload = successNotificationTemplate({
      description: "Check the inbox on this device",
      reason: "invisible",
      title: INVISIBLE.title,
    });
    assert.equal(payload.title, "Link copied");
    assert.equal(payload.message, "Check the inbox on this device");
  });

  it("puts title and description in the message when there is an action", () => {
    const payload = successNotificationTemplate(ELSEWHERE);
    assert.equal(payload.title, undefined);
    assert.ok(isValidElement(payload.message));
    assert.equal(payload.message.type, NotificationMessage);
    const props = (payload.message as ReactElement).props as {
      action: { label: string };
      description?: string;
      id: string;
      title: string;
    };
    assert.equal(props.title, "Anna added");
    assert.equal(props.description, undefined);
    assert.equal(props.action.label, "View person");
    assert.equal(props.id, payload.id);
    assert.deepEqual(payload.styles, {
      body: { overflow: "visible" },
      description: { overflow: "visible" },
    });
  });

  it("does not set overflow styles when there is no action", () => {
    const payload = successNotificationTemplate(INVISIBLE);
    assert.equal(payload.styles, undefined);
  });

  it("keeps a caller id on an update payload", () => {
    const payload = successNotificationTemplate({
      id: "loading-toast",
      reason: "long-running",
      title: LONG_RUNNING.title,
    });
    assert.equal(payload.id, "loading-toast");
  });

  it("does not pass reason to Mantine", () => {
    const payload = successNotificationTemplate(ELSEWHERE);
    assert.equal("reason" in payload, false);
  });

  it("restarts the countdown when a result replaces a loading notification", () => {
    const replaced = {
      ...loadingNotificationTemplate(COPY),
      ...successNotificationTemplate(LONG_RUNNING),
    };
    assert.equal(replaced.loading, false);
    assert.equal(replaced.autoClose, BONDERY_NOTIFICATIONS_PROPS.autoClose);

    const failed = {
      ...loadingNotificationTemplate(COPY),
      ...errorNotificationTemplate(COPY),
    };
    assert.equal(failed.autoClose, BONDERY_NOTIFICATIONS_PROPS.autoClose);
  });
});
