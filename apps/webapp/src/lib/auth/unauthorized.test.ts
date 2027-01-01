import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ApiError, sessionEndReasonFromError } from "@bondery/helpers/api";
import { sessionEndReasonFromResponse } from "./unauthorized.js";

function refusal(code: string, status = 401): Response {
  return new Response(
    JSON.stringify({ error: { code, message: "nope", type: "authentication_error" } }),
    { status },
  );
}

describe("sessionEndReasonFromResponse", () => {
  it("names the reason of each session code", async () => {
    assert.equal(await sessionEndReasonFromResponse(refusal("auth_required")), "session_expired");
    assert.equal(await sessionEndReasonFromResponse(refusal("account_deleted")), "account_deleted");
  });

  it("is null for a 401 that names another code", async () => {
    assert.equal(await sessionEndReasonFromResponse(refusal("invalid_api_key")), null);
  });

  it("is null for a 401 with no readable code", async () => {
    const response = new Response("Unauthorized", { status: 401 });

    assert.equal(await sessionEndReasonFromResponse(response), null);
  });

  it("is null for an upstream provider failure", async () => {
    assert.equal(await sessionEndReasonFromResponse(refusal("upstream_provider_error", 502)), null);
  });

  it("leaves the body for the caller to read", async () => {
    const response = refusal("auth_required");

    await sessionEndReasonFromResponse(response);

    assert.ok((await response.text()).includes("auth_required"));
  });
});

describe("sessionEndReasonFromError", () => {
  const error = (code: string, status: number) =>
    new ApiError({ code, developerMessage: "nope", status });

  it("names the reason of each session code", () => {
    assert.equal(sessionEndReasonFromError(error("auth_required", 401)), "session_expired");
    assert.equal(sessionEndReasonFromError(error("account_deleted", 401)), "account_deleted");
  });

  it("is null for a provider failure mapped to 502", () => {
    assert.equal(sessionEndReasonFromError(error("upstream_provider_error", 502)), null);
  });

  it("is null for a 401 that carries no session code", () => {
    assert.equal(sessionEndReasonFromError(error("internal_server_error", 401)), null);
  });
});
