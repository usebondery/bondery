/**
 * A deployment on a subdomain must not read the session cookie of its parent deployment.
 *
 * Production (`app.usebondery.com`) sets its session cookie on `usebondery.com`. Beta
 * (`app.beta.usebondery.com`) sets its own on `beta.usebondery.com`. A browser sends both to the
 * beta API, and both used one name. Better Auth keeps the last duplicate, so a production cookie
 * created after the beta one made every beta session lookup fail: the authorize endpoint sent a
 * signed-in user back to the login page, and the step-up page never saw a fresh session.
 *
 * Requires a migrated Postgres and Redis, like `me-step-up.test.ts`.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { prisma } from "@bondery/db";
import { generateId } from "@bondery/helpers/ids";
import type { FastifyInstance } from "fastify";
import type { MagicLinkSendPayload } from "../lib/auth/send-magic-link.js";
import { shutdownRedis } from "../lib/data/redis.js";
import { loadTestEnv } from "./load-test-env.js";

const BETA_WEBAPP_URL = "https://app.beta.usebondery.com";
const BETA_API_URL = "https://api.beta.usebondery.com";
const PRODUCTION_SESSION_COOKIE = "__Secure-better-auth.session_token";
const PRODUCTION_LAST_METHOD_COOKIE = "better-auth.last_used_login_method";
const BETA_LAST_METHOD_COOKIE = "better-auth-beta-usebondery-com.last_used_login_method";
const NEWLINE_OR_COMMA_PATTERN = /[\n,]/u;
const COOKIE_DOMAIN_PATTERN = /Domain=beta\.usebondery\.com/u;

process.env["BONDERY_PUBLIC_WEBAPP_URL"] = BETA_WEBAPP_URL;
process.env["BONDERY_PUBLIC_API_URL"] = BETA_API_URL;
loadTestEnv();

const { createTestApp } = await import("./create-test-app.js");
const { setMagicLinkSendCaptureForTests } = await import("../lib/auth/send-magic-link.js");

function cookiePairs(header: string | string[] | undefined): string[] {
  const raw = Array.isArray(header) ? header.join("\n") : (header ?? "");
  return raw
    .split(NEWLINE_OR_COMMA_PATTERN)
    .map((part) => part.trim().split(";")[0]?.trim())
    .filter((part): part is string => Boolean(part) && part.includes("="));
}

describe("session cookie isolation between deployments", () => {
  let app: FastifyInstance;
  const createdUserIds: string[] = [];
  let lastSend: MagicLinkSendPayload | null = null;

  before(async () => {
    app = await createTestApp();
  });

  after(async () => {
    setMagicLinkSendCaptureForTests(null);
    await app.close();
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await shutdownRedis();
  });

  async function signIn(email: string) {
    const ip = (() => {
      const bytes = createHash("sha256").update(email).digest();
      return `10.${bytes[0]}.${bytes[1]}.${bytes[2] === 0 ? 1 : bytes[2]}`;
    })();
    setMagicLinkSendCaptureForTests((payload) => {
      lastSend = payload;
    });
    const send = await app.inject({
      headers: { "content-type": "application/json", origin: BETA_WEBAPP_URL },
      method: "POST",
      payload: {
        callbackURL: `${BETA_WEBAPP_URL}/auth/start`,
        email,
        errorCallbackURL: `${BETA_WEBAPP_URL}/login`,
      },
      remoteAddress: ip,
      url: "/auth/sign-in/magic-link",
    });
    assert.equal(send.statusCode, 200, send.body);
    assert.ok(lastSend?.url);

    const verifyUrl = new URL(lastSend.url);
    const verify = await app.inject({
      headers: { origin: BETA_WEBAPP_URL },
      method: "GET",
      remoteAddress: ip,
      url: `${verifyUrl.pathname}${verifyUrl.search}`,
    });
    assert.equal(verify.statusCode, 302, verify.body);

    const user = await prisma.user.findUnique({ where: { email } });
    assert.ok(user);
    createdUserIds.push(user.id);
    return { setCookie: verify.headers["set-cookie"], user };
  }

  it("scopes the cookie to the deployment domain and keeps it off the production name", async () => {
    const { setCookie } = await signIn(`cookie-isolation-${generateId()}@example.test`);
    const raw = Array.isArray(setCookie) ? setCookie.join("\n") : String(setCookie);

    assert.match(raw, COOKIE_DOMAIN_PATTERN);
    const sessionPair = cookiePairs(setCookie).find((pair) => pair.includes("session_token="));
    assert.ok(sessionPair, "the sign-in set no session cookie");
    assert.notEqual(
      sessionPair.split("=")[0],
      PRODUCTION_SESSION_COOKIE,
      "beta must not reuse the production session cookie name",
    );
  });

  it("scopes the last-used login method cookie the same way", async () => {
    const { setCookie } = await signIn(`cookie-last-method-${generateId()}@example.test`);
    const names = cookiePairs(setCookie).map((pair) => pair.split("=")[0]);

    assert.ok(
      names.includes(BETA_LAST_METHOD_COOKIE),
      `expected ${BETA_LAST_METHOD_COOKIE}, got ${names.join(", ")}`,
    );
    assert.equal(
      names.includes(PRODUCTION_LAST_METHOD_COOKIE),
      false,
      "beta must not overwrite the production last-used cookie",
    );
  });

  it("still finds the session when a production cookie of the same site arrives last", async () => {
    const { setCookie } = await signIn(`cookie-collision-${generateId()}@example.test`);
    const own = cookiePairs(setCookie).join("; ");
    const productionCookie = `${PRODUCTION_SESSION_COOKIE}=${"a".repeat(32)}.${"b".repeat(44)}`;

    // A browser orders cookies by path and then by creation time. The production cookie is the
    // newest here, so it comes last, and the last duplicate is the one Better Auth keeps.
    const response = await app.inject({
      headers: { cookie: `${own}; ${productionCookie}`, origin: BETA_WEBAPP_URL },
      method: "POST",
      url: "/me/step-up",
    });

    assert.equal(response.statusCode, 201, response.body);
  });

  it("returns the session to the webapp's own check when a production cookie arrives first", async () => {
    const { setCookie } = await signIn(`cookie-get-session-${generateId()}@example.test`);
    const own = cookiePairs(setCookie).join("; ");
    const productionCookie = `${PRODUCTION_SESSION_COOKIE}=${"a".repeat(32)}.${"b".repeat(44)}`;

    const response = await app.inject({
      headers: { cookie: `${productionCookie}; ${own}`, origin: BETA_WEBAPP_URL },
      method: "GET",
      url: "/auth/get-session",
    });

    assert.equal(response.statusCode, 200, response.body);
    const body = JSON.parse(response.body) as { session?: { createdAt?: string } } | null;
    assert.ok(body?.session?.createdAt, "the session was not found");
  });

  it("still finds the session when the production cookie arrives first", async () => {
    const { setCookie } = await signIn(`cookie-order-${generateId()}@example.test`);
    const own = cookiePairs(setCookie).join("; ");
    const productionCookie = `${PRODUCTION_SESSION_COOKIE}=${"a".repeat(32)}.${"b".repeat(44)}`;

    const response = await app.inject({
      headers: { cookie: `${productionCookie}; ${own}`, origin: BETA_WEBAPP_URL },
      method: "POST",
      url: "/me/step-up",
    });

    assert.equal(response.statusCode, 201, response.body);
  });
});
