/**
 * Dispatch turns an envelope into a reply and never throws.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bridgeReplySchema } from "@bondery/schemas/bridge/protocol";
import { createScriptedHost } from "#linkedin/__fixtures__/scriptedHost.js";
import { dispatchLinkedIn } from "#linkedin/bridge/dispatch.js";

const RUN_ID = "33333333-3333-4333-8333-333333333333";

function errorReply(reply: Awaited<ReturnType<typeof dispatchLinkedIn>>) {
  if (reply.ok) {
    throw new Error("expected an error reply");
  }
  return reply;
}

function discoverResult(reply: Awaited<ReturnType<typeof dispatchLinkedIn>>) {
  if (!reply.ok || !("connections" in reply.result)) {
    throw new Error("discover reply was not ok");
  }
  return reply.result;
}

describe("dispatchLinkedIn", () => {
  it("returns a structured error for an invalid envelope", async () => {
    const scripted = createScriptedHost();
    const reply = await dispatchLinkedIn(scripted.host, {
      op: "refresh",
      requestId: "req-bad",
      runId: RUN_ID,
      v: 1,
    });
    const error = errorReply(reply);
    assert.equal(error.error.code, "parse-failed");
    assert.equal(error.requestId, "req-bad");
    assert.equal(error.runId, RUN_ID);
    assert.equal(error.v, 1);

    const missing = errorReply(await dispatchLinkedIn(scripted.host, null));
    assert.equal(missing.error.code, "parse-failed");
    assert.equal(scripted.paths.length, 0);
  });

  it("runs a valid discover envelope without throwing", async () => {
    const scripted = createScriptedHost({
      respond: () => ({
        authRedirect: false,
        body: {
          data: { "*elements": [], paging: { count: 0, links: [], start: 0 } },
          included: [],
        },
        status: 200,
      }),
    });

    const reply = await dispatchLinkedIn(scripted.host, {
      args: { recentUrns: [], watermarkMs: 0 },
      op: "discover",
      requestId: "req-1",
      runId: RUN_ID,
      v: 1,
    });

    assert.equal(bridgeReplySchema.safeParse(reply).success, true);
    const result = discoverResult(reply);
    assert.deepEqual(result.connections, []);
    assert.equal(result.stopReason, "end_of_list");
    assert.equal(result.watermarkMs, 0);
  });

  it("emits auth-required when enrich has no LinkedIn session", async () => {
    const scripted = createScriptedHost({ csrfToken: null });
    const reply = await dispatchLinkedIn(scripted.host, {
      args: { handle: "ada-lovelace" },
      op: "enrich",
      requestId: "req-enrich",
      runId: RUN_ID,
      v: 1,
    });
    const error = errorReply(reply);
    assert.equal(error.error.code, "auth-required");
    assert.equal(bridgeReplySchema.safeParse(reply).success, true);
  });
});
