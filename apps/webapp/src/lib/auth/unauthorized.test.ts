import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ApiError } from "@bondery/helpers/api";
import { isSessionExpiredApiError, isSessionExpiredResponse } from "./unauthorized.js";

function errorBody(code: string): string {
  return JSON.stringify({ error: { code, message: "nope", type: "authentication_error" } });
}

describe("isSessionExpiredResponse", () => {
  it("is true for a 401 that names the session code", async () => {
    const response = new Response(errorBody("auth_required"), { status: 401 });

    assert.equal(await isSessionExpiredResponse(response), true);
  });

  it("is false for a 401 that names another code", async () => {
    const response = new Response(errorBody("invalid_api_key"), { status: 401 });

    assert.equal(await isSessionExpiredResponse(response), false);
  });

  it("is false for a 401 with no readable code", async () => {
    const response = new Response("Unauthorized", { status: 401 });

    assert.equal(await isSessionExpiredResponse(response), false);
  });

  it("is false for an upstream provider failure", async () => {
    const response = new Response(errorBody("upstream_provider_error"), { status: 502 });

    assert.equal(await isSessionExpiredResponse(response), false);
  });

  it("leaves the body for the caller to read", async () => {
    const body = errorBody("auth_required");
    const response = new Response(body, { status: 401 });

    await isSessionExpiredResponse(response);

    assert.equal(await response.text(), body);
  });
});

describe("isSessionExpiredApiError", () => {
  it("is true for a 401 auth_required error", () => {
    const error = new ApiError({
      code: "auth_required",
      developerMessage: "Unauthorized",
      status: 401,
    });

    assert.equal(isSessionExpiredApiError(error), true);
  });

  it("is false for a provider failure mapped to 502", () => {
    const error = new ApiError({
      code: "upstream_provider_error",
      developerMessage: "Upstream provider request failed",
      status: 502,
    });

    assert.equal(isSessionExpiredApiError(error), false);
  });

  it("is false for a 401 that carries no session code", () => {
    const error = new ApiError({
      code: "internal_server_error",
      developerMessage: "HTTP 401",
      status: 401,
    });

    assert.equal(isSessionExpiredApiError(error), false);
  });
});
