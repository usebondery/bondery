import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { API_ROUTES, BETTER_AUTH_BASE_PATH } from "@bondery/helpers/globals/paths";
import Fastify from "fastify";
import {
  type FastifyZodOpenApiTypeProvider,
  serializerCompiler,
  validatorCompiler,
} from "fastify-zod-openapi";
import { registerOAuthProvidersRoutes } from "../lib/auth/oauth-providers-routes.js";
import {
  BETTER_AUTH_SIGN_IN_SOCIAL_PATH,
  resolveSocialOAuthFeature,
} from "../lib/auth/oauth-social-request.js";
import { mapErrorToResponse } from "../lib/platform/errors/map-to-response.js";
import type { AppFastifyInstance } from "../lib/platform/fastify-types.js";
import { assertFeatureAvailable } from "../lib/platform/require-feature.js";
import { featureSnapshotFor, fullyConfiguredFeatureEnv } from "./feature-snapshot.js";
import { loadTestEnv } from "./load-test-env.js";

/**
 * Minimal Fastify, with no Better Auth and no Prisma. `buildApp` registers auth strategies that
 * construct the Better Auth instance and probe Postgres. The feature snapshot is decorated by
 * hand, which is what `registerFeatures` does in the real app.
 */
async function buildOAuthProvidersApp(env: Record<string, string>) {
  const app = Fastify()
    .withTypeProvider<FastifyZodOpenApiTypeProvider>()
    .setValidatorCompiler(validatorCompiler)
    .setSerializerCompiler(serializerCompiler);

  app.setErrorHandler((error, request, reply) => {
    const { statusCode, body } = mapErrorToResponse(
      error as Parameters<typeof mapErrorToResponse>[0],
      request,
    );
    return reply.status(statusCode).send(body);
  });

  app.decorate("features", featureSnapshotFor(env));
  registerOAuthProvidersRoutes(app as AppFastifyInstance);

  app.route({
    async handler(request) {
      const feature = resolveSocialOAuthFeature(request.method, request.url, request.body);
      if (feature) {
        assertFeatureAvailable(request, feature);
      }

      return { forwarded: true };
    },
    method: ["GET", "POST"],
    url: `${BETTER_AUTH_BASE_PATH}/*`,
  });

  await app.ready();
  return app;
}

const SIGN_IN_GITHUB = {
  headers: { "content-type": "application/json" },
  method: "POST",
  payload: { callbackURL: "http://localhost/login", provider: "github" },
  url: BETTER_AUTH_SIGN_IN_SOCIAL_PATH,
} as const;

describe("oauth providers HTTP", () => {
  it("gET /oauth-providers reads the feature snapshot, not Better Auth", async () => {
    loadTestEnv();
    const app = await buildOAuthProvidersApp(fullyConfiguredFeatureEnv());
    const response = await app.inject({ method: "GET", url: API_ROUTES.OAUTH_PROVIDERS });
    assert.equal(response.statusCode, 200);
    assert.equal(response.headers["cache-control"], "public, max-age=60");
    const body = response.json() as {
      oauthProviders: { email: boolean; github: boolean; linkedin: boolean };
    };
    assert.equal(body.oauthProviders.github, true);
    assert.equal(body.oauthProviders.linkedin, true);
    assert.equal(typeof body.oauthProviders.email, "boolean");
    await app.close();
  });

  it("gET /oauth-providers reports a provider off while its feature is unconfigured", async () => {
    loadTestEnv();
    const app = await buildOAuthProvidersApp({});
    const response = await app.inject({ method: "GET", url: API_ROUTES.OAUTH_PROVIDERS });
    const body = response.json() as { oauthProviders: { github: boolean; linkedin: boolean } };
    assert.equal(body.oauthProviders.github, false);
    assert.equal(body.oauthProviders.linkedin, false);
    await app.close();
  });

  it("pOST /auth/sign-in/social answers 404 feature_unavailable while the feature is off", async () => {
    loadTestEnv();
    const app = await buildOAuthProvidersApp({});
    const response = await app.inject(SIGN_IN_GITHUB);
    assert.equal(response.statusCode, 404);
    const body = response.json() as { error: { code: string; type: string } };
    assert.equal(body.error.code, "feature_unavailable");
    assert.equal(body.error.type, "not_found_error");
    await app.close();
  });

  it("pOST /auth/sign-in/social reaches Better Auth once the feature is available", async () => {
    loadTestEnv();
    const app = await buildOAuthProvidersApp(fullyConfiguredFeatureEnv());
    const response = await app.inject(SIGN_IN_GITHUB);
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), { forwarded: true });
    await app.close();
  });

  it("gates GitHub and LinkedIn separately", async () => {
    loadTestEnv();
    const full = fullyConfiguredFeatureEnv();
    const githubOnly = Object.fromEntries(
      Object.entries(full).filter(([key]) => !key.includes("LINKEDIN")),
    );
    const app = await buildOAuthProvidersApp(githubOnly);

    assert.equal((await app.inject(SIGN_IN_GITHUB)).statusCode, 200);
    const linkedin = await app.inject({
      ...SIGN_IN_GITHUB,
      payload: { callbackURL: "http://localhost/login", provider: "linkedin" },
    });
    assert.equal(linkedin.statusCode, 404);
    await app.close();
  });
});
