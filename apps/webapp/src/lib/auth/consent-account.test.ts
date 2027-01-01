import assert from "node:assert/strict";
import { afterEach, describe, it, mock } from "node:test";
import { resolveConsentAccount } from "./consent-account.js";

const API = "https://api.example.test";
const USER = { email: "ada@example.com", name: "ada" };
const FALLBACK = { avatarUrl: null, email: "ada@example.com", name: "ada" };

function answer(body: unknown, status = 200) {
  return mock.method(globalThis, "fetch", async () => Response.json(body, { status }));
}

describe("resolveConsentAccount", () => {
  afterEach(() => mock.restoreAll());

  it("shows the profile name and photo of the consenting session", async () => {
    const request = answer({
      data: { avatarUrl: "https://files.test/a.jpg", email: USER.email, name: "Ada" },
    });

    assert.deepEqual(await resolveConsentAccount(API, USER), {
      avatarUrl: "https://files.test/a.jpg",
      email: USER.email,
      name: "Ada",
    });
    const [url, init] = (request.mock.calls[0]?.arguments ?? []) as unknown as [
      string,
      RequestInit,
    ];
    assert.equal(url, `${API}/me/settings`);
    assert.equal(init.credentials, "include");
  });

  it("never shows the profile of another account", async () => {
    answer({ data: { avatarUrl: "https://files.test/b.jpg", email: "bo@test", name: "Bo" } });

    assert.deepEqual(await resolveConsentAccount(API, USER), FALLBACK);
  });

  it("keeps the email when the profile cannot be read", async () => {
    answer({ data: { avatarUrl: 7, email: USER.email, name: "Ada" } });
    assert.deepEqual(await resolveConsentAccount(API, USER), FALLBACK);

    answer({ error: {} }, 401);
    assert.deepEqual(await resolveConsentAccount(API, USER), FALLBACK);

    mock.method(globalThis, "fetch", async () => {
      throw new TypeError("offline");
    });
    assert.deepEqual(await resolveConsentAccount(API, USER), FALLBACK);
  });
});
