/**
 * A bare self-host install: no Stripe, Mapy.com, Anthropic or PostHog value.
 *
 * This is the class of failure behind GitHub issue #182. A deployment that ships example values
 * for optional services boots fine, then a route calls the provider with a placeholder, the
 * provider answers 401, and the webapp reads that 401 as its own session ending. ADR 0038 asks for
 * a check that boots the API with nothing set and calls the authenticated routes.
 *
 * What runs here needs no database. A request reaches the feature gate before it reaches a
 * handler, so a route that belongs to a feature answers without touching Postgres. The session is
 * stubbed at Better Auth, which is the one call that would otherwise need a user row. The routes
 * that do need Postgres are walked by `bare-self-host-routes.test.ts`, in the `test:auth` suite.
 *
 * Three deployments are built, because each reproduces a different way to get this wrong:
 *
 * - blank: every feature key is empty, which is what the shipped deploy example now holds.
 * - placeholders: every feature key holds the manifest example value, such as `sk_live_<...>`.
 *   This is the #182 repro. The upgrade switch is off, as it was for the reporter.
 * - placeholders, billing on: an operator who flipped the switch and left the keys. The API must
 *   still boot, and billing must still read as unconfigured.
 */

import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { ENV_MANIFEST, getFeatureEnvVars, hasRealEnvValue } from "@bondery/helpers/env";
import {
  FEATURE_IDS,
  FEATURE_REGISTRY,
  type FeatureId,
  type FeatureSnapshot,
} from "@bondery/helpers/features";
import { API_ROUTES } from "@bondery/helpers/globals/paths";
import type { FeaturesResponse } from "@bondery/schemas/features";
import type { FastifyInstance, RouteOptions } from "fastify";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const BILLING_FLAG = FEATURE_REGISTRY.billing.enabledBy as string;
const SESSION_HEADER = "x-bare-self-host-session";
const PLACEHOLDER_ID = "00000000-0000-4000-8000-000000000000";
const PATH_PARAM_PATTERN = /:[A-Za-z0-9_]+/gu;
const STACK_FRAME_PATTERN = /\n\s+at\s+\S+.*:\d+:\d+|node_modules|\.ts:\d+:\d+/u;
const INHERITED_METHODS = new Set(["HEAD", "OPTIONS"]);
const METHODS_WITH_BODY = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** Every env key that belongs to a feature, from the manifest tag and the registry. */
function featureEnvKeys(): string[] {
  const keys = new Set<string>();
  for (const id of FEATURE_IDS) {
    for (const entry of getFeatureEnvVars(id)) {
      keys.add(entry.canonical);
    }
    for (const key of FEATURE_REGISTRY[id].requires) {
      keys.add(key);
    }
  }
  return [...keys];
}

function exampleValueOf(key: string): string {
  const entry = ENV_MANIFEST.find((candidate) => candidate.canonical === key);
  assert.ok(entry, `${key} is not in the env manifest`);
  return entry.exampleValue;
}

type Profile = { env: Record<string, string>; label: string };

const KEYS = featureEnvKeys();

const BLANK: Profile = {
  env: Object.fromEntries(KEYS.map((key) => [key, ""])),
  label: "blank",
};
const PLACEHOLDERS: Profile = {
  env: {
    ...Object.fromEntries(KEYS.map((key) => [key, exampleValueOf(key)])),
    [BILLING_FLAG]: "false",
  },
  label: "shipped placeholders, billing off",
};
const PLACEHOLDERS_BILLING_ON: Profile = {
  env: { ...PLACEHOLDERS.env, [BILLING_FLAG]: "true" },
  label: "shipped placeholders, billing on",
};

type Deployment = {
  app: FastifyInstance;
  routes: RouteOptions[];
};

/**
 * Builds the app with one profile applied to the process env, then restores the env.
 *
 * `@fastify/env` also reads `.env.development.local` when it exists. An env var that is already
 * present, even empty, wins over that file, so a developer's real Mapy.com key cannot make the
 * "blank" deployment less bare.
 */
async function buildDeployment(profile: Profile): Promise<Deployment> {
  const saved = new Map(KEYS.map((key) => [key, process.env[key]]));
  Object.assign(process.env, profile.env);
  try {
    const routes: RouteOptions[] = [];
    const { createTestApp } = await import("./create-test-app.js");
    const app = await createTestApp({
      onRoute: (route) => {
        routes.push(route);
      },
    });
    return { app, routes };
  } finally {
    for (const [key, value] of saved) {
      if (value === undefined) {
        Reflect.deleteProperty(process.env, key);
      } else {
        process.env[key] = value;
      }
    }
  }
}

/** Routes that declare a feature, one per method that a client can call. */
/**
 * Features whose routes take no session, because a browser cannot send one. CSP reports come
 * from the browser itself, so the route answers an anonymous caller and never reads 401.
 */
const PUBLIC_FEATURES: ReadonlySet<FeatureId> = new Set<FeatureId>(["csp-reports"]);

function featureRoutes(routes: readonly RouteOptions[]) {
  return routes.flatMap((route) => {
    const feature = route.config?.feature;
    if (feature === undefined) {
      return [];
    }
    const methods = (Array.isArray(route.method) ? route.method : [route.method]).map((method) =>
      String(method).toUpperCase(),
    );
    return methods
      .filter((method) => !INHERITED_METHODS.has(method))
      .map((method) => ({
        feature,
        gate: route.config?.featureGate,
        method,
        url: route.url.replace(PATH_PARAM_PATTERN, PLACEHOLDER_ID),
      }));
  });
}

function errorCodeOf(body: string): string | undefined {
  try {
    const parsed: unknown = JSON.parse(body);
    const code = (parsed as { error?: { code?: unknown } } | null)?.error?.code;
    return typeof code === "string" ? code : undefined;
  } catch {
    return undefined;
  }
}

/** A signed-in request. The stub below reads the header, so no database is involved. */
function signedIn(method: string, url: string) {
  return {
    headers: { "content-type": "application/json", [SESSION_HEADER]: "1" },
    method: method as "GET",
    ...(METHODS_WITH_BODY.has(method) ? { payload: "{}" } : {}),
    url,
  };
}

const profiles = [BLANK, PLACEHOLDERS, PLACEHOLDERS_BILLING_ON];

for (const profile of profiles) {
  describe(`bare self-host: ${profile.label}`, () => {
    let deployment: Deployment;
    let restoreSession: () => void;

    before(async () => {
      const { auth } = await import("../lib/auth/index.js");
      const api = auth.api as unknown as { getSession: unknown };
      const original = api.getSession;
      api.getSession = async ({ headers }: { headers: Headers }) =>
        headers.get(SESSION_HEADER) === "1"
          ? {
              session: { id: "bare-session" },
              user: { email: "bare@example.test", id: PLACEHOLDER_ID },
            }
          : null;
      restoreSession = () => {
        api.getSession = original;
      };

      deployment = await buildDeployment(profile);
    });

    after(async () => {
      restoreSession();
      await deployment.app.close();
    });

    it("boots, and reports every feature as not available", () => {
      const snapshot: FeatureSnapshot = deployment.app.features;

      // A switch that is on by default needs no value, so a bare deployment offers exactly those.
      const offeredByDefault = FEATURE_IDS.filter((id) => FEATURE_REGISTRY[id].isOnByDefault);
      const available = FEATURE_IDS.filter((id) => snapshot[id].state === "available");
      assert.deepEqual(available, offeredByDefault);
      for (const id of FEATURE_IDS) {
        assert.notEqual(snapshot[id].state, "unlicensed", id);
      }
      assert.equal(
        snapshot.billing.state,
        profile === PLACEHOLDERS_BILLING_ON ? "unconfigured" : "disabled",
      );
    });

    it("holds no client for any provider, so nothing can call one with a placeholder", async () => {
      const { getBilling, getStripeClient } = await import("../services/billing/stripe.js");
      const { getMapsClient } = await import("../lib/integrations/mapy-client.js");
      const { getChatApiKey } = await import("../services/chat/provider.js");

      assert.equal(getStripeClient(), null);
      assert.equal(getBilling(), null);
      assert.equal(getMapsClient(), null);
      assert.equal(getChatApiKey(), null);
    });

    it("answers GET /features without a session and offers nothing", async () => {
      const response = await deployment.app.inject({ method: "GET", url: API_ROUTES.FEATURES });

      assert.equal(response.statusCode, 200);
      const { features } = response.json() as FeaturesResponse;
      assert.deepEqual(
        features.map((feature) => feature.id),
        [...FEATURE_IDS],
      );
      for (const feature of features) {
        const allowed = FEATURE_REGISTRY[feature.id].isOnByDefault
          ? ["available"]
          : ["disabled", "unconfigured"];
        assert.ok(allowed.includes(feature.state), `${feature.id} ${feature.state}`);
      }
      assert.equal(STACK_FRAME_PATTERN.test(response.body), false);
    });

    it("answers a signed-in call to every feature route without 401, 5xx or a stack trace", async () => {
      // A feature that is on by default is served, not gated, on a bare deployment. Its handler
      // reads the database, which this test does not have, so only gated features belong here.
      const routes = featureRoutes(deployment.routes).filter(
        (route) => route.gate === "state" && !FEATURE_REGISTRY[route.feature].isOnByDefault,
      );
      // A walk over no routes would pass. Every feature that owns user-driven routes must show up.
      for (const id of ["address-lookup", "ai-chat", "billing"] satisfies FeatureId[]) {
        assert.ok(
          routes.some((route) => route.feature === id),
          `no ${id} route was found in the route table`,
        );
      }

      const failures: string[] = [];
      let gated = 0;
      for (const route of routes) {
        const response = await deployment.app.inject(signedIn(route.method, route.url));
        const label = `${route.method} ${route.url} -> ${response.statusCode}`;
        const code = errorCodeOf(response.body);

        if (response.statusCode === 401) {
          failures.push(`${label}: a signed-in caller must never read 401 (${code})`);
        } else if (response.statusCode >= 500) {
          failures.push(`${label}: server error (${code})`);
        } else if (STACK_FRAME_PATTERN.test(response.body)) {
          failures.push(`${label}: the body carries a stack trace`);
        } else if (response.statusCode === 404 && code !== "feature_unavailable") {
          failures.push(`${label}: 404 must be feature_unavailable, got ${code}`);
        }
        if (code === "feature_unavailable") {
          gated += 1;
        }
      }

      assert.deepEqual(failures, []);
      // Validation runs before the gate, so a route that wants a body may answer 400. Some must
      // still reach the gate, or the walk proves nothing about it.
      assert.ok(gated > 0, "no route reached its feature gate");
    });

    it("still answers 401 to a caller with no session, whatever the feature state", async () => {
      const routes = featureRoutes(deployment.routes).filter(
        (route) => route.gate === "state" && !PUBLIC_FEATURES.has(route.feature),
      );

      for (const route of routes) {
        const response = await deployment.app.inject({
          method: route.method as "GET",
          url: route.url,
        });

        assert.equal(response.statusCode, 401, `${route.method} ${route.url}`);
        assert.equal(errorCodeOf(response.body), "auth_required");
      }
    });

    it("answers the Stripe webhook 404 feature_unavailable, never 401 or 5xx", async () => {
      const response = await deployment.app.inject({
        headers: { "content-type": "application/json", "stripe-signature": "t=1,v1=invalid" },
        method: "POST",
        payload: "{}",
        url: API_ROUTES.WEBHOOKS_STRIPE,
      });

      assert.equal(response.statusCode, 404);
      assert.equal(errorCodeOf(response.body), "feature_unavailable");
    });
  });
}

describe("bare self-host: the profiles are bare", () => {
  const ids: readonly FeatureId[] = FEATURE_IDS;

  it("cover every key of every feature, taken from the manifest and the registry", () => {
    for (const id of ids) {
      for (const key of FEATURE_REGISTRY[id].requires) {
        assert.ok(key in BLANK.env, `${key} is missing from the blank profile`);
        assert.ok(key in PLACEHOLDERS.env, `${key} is missing from the placeholder profile`);
      }
    }
    assert.ok(KEYS.length >= 11, `expected the feature keys, got ${KEYS.length}`);
  });

  it("hold no real value in any key, by the same rule the registry applies", () => {
    for (const profile of [BLANK, PLACEHOLDERS, PLACEHOLDERS_BILLING_ON]) {
      for (const key of KEYS) {
        if (key === BILLING_FLAG) {
          continue;
        }
        assert.equal(hasRealEnvValue(key, profile.env[key]), false, `${profile.label}: ${key}`);
      }
    }
  });
});
