import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { errorNotificationTemplate } from "#Notifications/errorNotificationTemplate.js";
import { informationNotificationTemplate } from "#Notifications/informationNotificationTemplate.js";
import { loadingNotificationTemplate } from "#Notifications/loadingNotificationTemplate.js";
import { BONDERY_NOTIFICATIONS_PROPS } from "#Notifications/notificationsProps.js";
import { successNotificationTemplate } from "#Notifications/successNotificationTemplate.js";
import { warningNotificationTemplate } from "#Notifications/warningNotificationTemplate.js";

const COPY = { description: "Body", title: "Title" };

describe("notification templates and auto-close", () => {
  it("never closes a loading notification by itself", () => {
    const payload = loadingNotificationTemplate(COPY);
    assert.equal(payload.loading, true);
    assert.equal(payload.autoClose, false);
  });

  it("closes every other template after the shared time", () => {
    const payloads = [
      successNotificationTemplate(COPY),
      errorNotificationTemplate(COPY),
      warningNotificationTemplate(COPY),
      informationNotificationTemplate(COPY),
    ];
    for (const payload of payloads) {
      assert.equal(payload.loading, false);
      assert.equal(payload.autoClose, BONDERY_NOTIFICATIONS_PROPS.autoClose);
    }
  });

  it("restarts the countdown when a result replaces a loading notification", () => {
    // `notifications.update` merges shallowly: `{ ...open, ...update }`.
    const replaced = {
      ...loadingNotificationTemplate(COPY),
      ...successNotificationTemplate(COPY),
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
