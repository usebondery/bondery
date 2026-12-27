import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LINKEDIN_HANDLE_MAX_LENGTH, LINKEDIN_PHOTO_URL_MAX_LENGTH } from "#bridge/linkedin.js";
import {
  BRIDGE_DISCOVER_CONNECTIONS_MAX,
  BRIDGE_DISPLAY_NAME_MAX_LENGTH,
  BRIDGE_ERROR_MESSAGE_MAX_LENGTH,
  BRIDGE_PROTOCOL_ERROR_CODES,
  BRIDGE_RECENT_URN_MAX_LENGTH,
  BRIDGE_RECENT_URNS_MAX,
  BRIDGE_REQUEST_ID_MAX_LENGTH,
  bridgeDispatchSchema,
  bridgeReplySchema,
  bridgeSessionResultSchema,
} from "#bridge/protocol.js";

const RUN_ID = "33333333-3333-4333-8333-333333333333";
const REQUEST_ID = "req-1";

function discoverResult(reply: ReturnType<typeof bridgeReplySchema.parse>) {
  if (!reply.ok || !("connections" in reply.result)) {
    throw new Error("discover reply was read as another op");
  }
  return reply.result;
}

function envelope(op: "baseline" | "discover" | "enrich" | "session", args: unknown) {
  return { args, op, requestId: REQUEST_ID, runId: RUN_ID, v: 1 as const };
}

describe("bridge protocol schemas", () => {
  it("accepts each dispatch op", () => {
    assert.equal(bridgeDispatchSchema.parse(envelope("session", {})).op, "session");
    assert.equal(bridgeDispatchSchema.parse(envelope("baseline", {})).op, "baseline");
    assert.equal(
      bridgeDispatchSchema.parse(
        envelope("discover", {
          recentUrns: ["urn:li:fsd_connection:1"],
          watermarkMs: 1_700_000_000_000,
        }),
      ).op,
      "discover",
    );
    assert.equal(
      bridgeDispatchSchema.parse(envelope("enrich", { handle: "ada-lovelace" })).op,
      "enrich",
    );
  });

  it("rejects an unknown op", () => {
    assert.equal(
      bridgeDispatchSchema.safeParse(envelope("refresh" as "session", {})).success,
      false,
    );
  });

  it("accepts one success result per op and an error reply", () => {
    const base = { requestId: REQUEST_ID, runId: RUN_ID, v: 1 as const };
    assert.equal(
      bridgeReplySchema.parse({
        ...base,
        ok: true,
        result: {
          displayName: "Ada Lovelace",
          photoUrl: null,
          publicIdentifier: "ada-lovelace",
          status: "signed_in",
        },
      }).ok,
      true,
    );
    assert.equal(
      bridgeReplySchema.parse({
        ...base,
        ok: true,
        result: { recentUrns: [], watermarkMs: null },
      }).ok,
      true,
    );
    assert.equal(
      bridgeReplySchema.parse({
        ...base,
        ok: true,
        result: { connections: [], recentUrns: [], stopReason: "watermark", watermarkMs: null },
      }).ok,
      true,
    );
    const discovered = discoverResult(
      bridgeReplySchema.parse({
        ...base,
        ok: true,
        result: {
          connections: [connection()],
          recentUrns: ["urn:li:fsd_connection:1"],
          stopReason: "watermark",
          watermarkMs: 1_700_000_000_000,
        },
      }),
    );
    assert.equal(discovered.connections.length, 1);
    assert.equal(discovered.watermarkMs, 1_700_000_000_000);
    assert.equal(
      bridgeReplySchema.parse({
        ...base,
        ok: true,
        result: {
          completeness: 1,
          sections: {
            bio: "ok",
            education: "empty",
            identity: "ok",
            location: "empty",
            workHistory: "ok",
          },
        },
      }).ok,
      true,
    );
    for (const code of BRIDGE_PROTOCOL_ERROR_CODES) {
      const reply = bridgeReplySchema.parse({
        ...base,
        error: { code, message: "Stopped." },
        ok: false,
      });
      assert.equal(reply.ok, false);
    }
  });

  it("accepts every discover stop reason and rejects the old end value", () => {
    const base = { requestId: REQUEST_ID, runId: RUN_ID, v: 1 as const };
    for (const stopReason of [
      "auth_required",
      "end_of_list",
      "page_cap",
      "throttled",
      "watermark",
    ] as const) {
      const reply = bridgeReplySchema.parse({
        ...base,
        ok: true,
        result: { connections: [], recentUrns: [], stopReason, watermarkMs: 1 },
      });
      const result = discoverResult(reply);
      assert.equal(result.stopReason, stopReason);
    }
    assert.equal(
      bridgeReplySchema.safeParse({
        ...base,
        ok: true,
        result: { connections: [], recentUrns: [], stopReason: "end", watermarkMs: 1 },
      }).success,
      false,
    );
  });

  it("rejects an unknown error code", () => {
    assert.equal(
      bridgeReplySchema.safeParse({
        error: { code: "nope", message: "Stopped." },
        ok: false,
        requestId: REQUEST_ID,
        runId: RUN_ID,
        v: 1,
      }).success,
      false,
    );
  });

  it("rejects the snake_case auth_required reply code", () => {
    assert.equal(
      bridgeReplySchema.safeParse({
        error: { code: "auth_required", message: "Stopped." },
        ok: false,
        requestId: REQUEST_ID,
        runId: RUN_ID,
        v: 1,
      }).success,
      false,
    );
    assert.equal(BRIDGE_PROTOCOL_ERROR_CODES.includes("auth-required"), true);
    assert.equal(
      (BRIDGE_PROTOCOL_ERROR_CODES as readonly string[]).includes("auth_required"),
      false,
    );
  });
});

function connection(handle = "ada") {
  return {
    connectedAt: "2026-12-14T12:00:00.000Z",
    firstName: "Ada",
    handle,
    headline: null,
    lastName: "Lovelace",
    photoUrl: null,
  };
}

describe("bridge protocol field limits", () => {
  it("rejects strings past their maximum", () => {
    const base = { requestId: REQUEST_ID, runId: RUN_ID, v: 1 as const };
    assert.equal(
      bridgeDispatchSchema.safeParse({
        ...envelope("session", {}),
        requestId: "r".repeat(BRIDGE_REQUEST_ID_MAX_LENGTH + 1),
      }).success,
      false,
    );
    assert.equal(
      bridgeReplySchema.safeParse({
        ...base,
        error: { code: "timeout", message: "m".repeat(BRIDGE_ERROR_MESSAGE_MAX_LENGTH + 1) },
        ok: false,
      }).success,
      false,
    );
    assert.equal(
      bridgeDispatchSchema.safeParse(
        envelope("discover", {
          recentUrns: ["u".repeat(BRIDGE_RECENT_URN_MAX_LENGTH + 1)],
          watermarkMs: null,
        }),
      ).success,
      false,
    );
    assert.equal(
      bridgeReplySchema.safeParse({
        ...base,
        ok: true,
        result: {
          displayName: "n".repeat(BRIDGE_DISPLAY_NAME_MAX_LENGTH + 1),
          photoUrl: null,
          publicIdentifier: "ada",
          status: "signed_in",
        },
      }).success,
      false,
    );
    assert.equal(
      bridgeDispatchSchema.safeParse(
        envelope("enrich", { handle: "h".repeat(LINKEDIN_HANDLE_MAX_LENGTH + 1) }),
      ).success,
      false,
    );
  });

  it("requires a nullable HTTPS photo on a signed-in session", () => {
    const signedIn = {
      displayName: "Ada Lovelace",
      photoUrl: "https://media.licdn.com/ada.jpg",
      publicIdentifier: "ada-lovelace",
      status: "signed_in" as const,
    };
    const accepts = (value: unknown) => bridgeSessionResultSchema.safeParse(value).success;
    const { photoUrl: _photoUrl, ...withoutPhoto } = signedIn;

    assert.equal(accepts(signedIn), true);
    assert.equal(accepts({ ...signedIn, photoUrl: null }), true);
    assert.equal(accepts(withoutPhoto), false);
    assert.equal(accepts({ ...signedIn, photoUrl: "http://media.licdn.com/ada.jpg" }), false);
    assert.equal(accepts({ ...signedIn, photoUrl: "data:image/png;base64,AA==" }), false);
    const long = `https://media.licdn.com/${"a".repeat(LINKEDIN_PHOTO_URL_MAX_LENGTH)}`;
    assert.equal(accepts({ ...signedIn, photoUrl: long }), false);
  });

  it("rejects discover lists past their maximum", () => {
    const urns = Array.from({ length: BRIDGE_RECENT_URNS_MAX + 1 }, (_, index) => `urn:${index}`);
    assert.equal(
      bridgeDispatchSchema.safeParse(envelope("discover", { recentUrns: urns, watermarkMs: null }))
        .success,
      false,
    );
    const connections = Array.from({ length: BRIDGE_DISCOVER_CONNECTIONS_MAX + 1 }, () =>
      connection(),
    );
    assert.equal(
      bridgeReplySchema.safeParse({
        ok: true,
        requestId: REQUEST_ID,
        result: { connections, recentUrns: [], stopReason: "page_cap", watermarkMs: 1 },
        runId: RUN_ID,
        v: 1,
      }).success,
      false,
    );
  });
});
