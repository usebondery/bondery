import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isValidElement } from "react";
import { errorNotificationTemplate } from "#Notifications/errorNotificationTemplate.js";
import { informationNotificationTemplate } from "#Notifications/informationNotificationTemplate.js";
import { loadingNotificationTemplate } from "#Notifications/loadingNotificationTemplate.js";
import { NotificationMessage } from "#Notifications/NotificationMessage.js";
import {
  ACTION_NOTIFICATION_AUTO_CLOSE_MS,
  BONDERY_NOTIFICATIONS_PROPS,
} from "#Notifications/notificationsProps.js";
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

  it("omits the body when a success notification has no description and no action", () => {
    const payload = successNotificationTemplate(INVISIBLE);
    assert.equal(payload.message, "");
  });

  it("keeps an optional description off the payload title", () => {
    const payload = successNotificationTemplate({
      description: "Check the inbox on this device",
      reason: "invisible",
      title: INVISIBLE.title,
    });
    assert.equal(payload.title, "Link copied");
    assert.equal(payload["data-mantine-notification"], "");
    assert.ok(isValidElement(payload.message));
    assert.equal(payload.message.type, NotificationMessage);
    assert.equal(payload.message.props.description, "Check the inbox on this device");
    assert.equal(payload.message.props.action, undefined);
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
