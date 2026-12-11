/**
 * Every route that belongs to an optional feature sits behind a feature gate.
 *
 * Phase 2 of ADR 0038 declares a route's feature in its route `config`, not in the route schema,
 * because a schema field would change the OpenAPI document. The OpenAPI file therefore cannot say
 * which routes are gated, so this test walks the route table of a fully built app instead.
 *
 * A route belongs to a feature when its path sits under a prefix that feature owns. The test fails
 * for a route under such a prefix that declares no feature, declares the wrong one, or uses the
 * wrong kind of gate. It also fails for a route that declares a feature but sits outside the
 * prefixes that feature owns, so the prefix table below cannot go stale.
 *
 * No database is needed: `createTestApp` builds the table without one.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FEATURE_IDS, type FeatureId } from "@bondery/helpers/features";
import { API_ROUTES } from "@bondery/helpers/globals/paths";
import type { RouteOptions } from "fastify";
import type { FeatureGateKind } from "../lib/platform/require-feature.js";
import { loadTestEnv } from "./load-test-env.js";

type OwnedPrefix = {
  /**
   * The gate a route under this prefix must use. A provider callback gates on `configured`
   * because an operator switch governs whether somebody may buy, never whether we record what the
   * provider says about a purchase that already exists. Every user-driven route gates on `state`.
   */
  gate: FeatureGateKind;
  prefix: string;
};

/**
 * Which URL prefixes each feature owns. `satisfies` makes a new feature id a compile error until
 * it is listed here, so a feature cannot be added without saying which routes it gates.
 */
const FEATURE_PREFIXES = {
  "address-lookup": [{ gate: "state", prefix: API_ROUTES.GEOCODE }],
  "ai-chat": [{ gate: "state", prefix: API_ROUTES.CHAT }],
  // Analytics owns no route. It captures events from the API and the webapp.
  analytics: [],
  // Sign-in providers share one Better Auth wildcard route, so no URL prefix belongs to either.
  // `resolveSocialOAuthFeature` reads the provider from the body and the route asserts the
  // feature, which `oauth-providers.test.ts` covers.
  "auth-github": [],
  "auth-linkedin": [],
  billing: [
    { gate: "state", prefix: API_ROUTES.SUBSCRIPTIONS },
    { gate: "configured", prefix: API_ROUTES.WEBHOOKS_STRIPE },
  ],
  // The `/dav/*` tree is not here: it mounts only while the feature is available, so a deployment
  // that does not offer CardDAV has no such route to gate.
  carddav: [{ gate: "state", prefix: API_ROUTES.ME_CARDDAV }],
  "csp-reports": [{ gate: "state", prefix: API_ROUTES.SECURITY_CSP_REPORT }],
} as const satisfies Record<FeatureId, readonly OwnedPrefix[]>;

const MUST_USE_CONFIGURED = /must use "configured"/u;
const MUST_USE_STATE = /must use "state"/u;
const CHAT_DECLARES_NONE = /belongs to "ai-chat" but declares no feature/u;
const BELONGS_TO_ADDRESS_LOOKUP = /belongs to "address-lookup"/u;
const BELONGS_TO_BILLING = /belongs to "billing"/u;
const CHAT_DECLARES_BILLING = /belongs to "ai-chat" but declares "billing"/u;
const UNDER_NO_PREFIX = /sits under no prefix that feature owns/u;
const DELIBERATELY_UNGATED = /listed as deliberately ungated/u;

type RouteKey = { method: string; url: string };

/**
 * Routes that sit under a feature's prefix and are deliberately not gated. Each carries the
 * reason, which is the part a future reader needs.
 */
const UNGATED_UNDER_FEATURE_PREFIX: readonly (RouteKey & { reason: string })[] = [
  {
    method: "GET",
    reason:
      "GET /subscriptions carries the chat quota and the plan that every deployment has, and its `upgradesEnabled` field is how a client learns that this deployment sells nothing. A 404 would take the quota with it (ADR 0038, corrections from phase 2).",
    url: API_ROUTES.SUBSCRIPTIONS,
  },
  {
    method: "GET",
    reason:
      "GET /me/carddav reports `enabled: false` with no devices while the feature is off, so the webapp can hide the tile without reading the feature list.",
    url: API_ROUTES.ME_CARDDAV,
  },
];

/**
 * A whole route tree that is deliberately not gated on a feature, with the reason.
 *
 * `/mcp` runs its tools on the caller's own agent, not on our Anthropic key. Gating it on
 * `ai-chat` would break MCP on every self-host install that has no Anthropic key.
 */
const UNGATED_TREES: readonly { prefix: string; reason: string }[] = [
  {
    prefix: API_ROUTES.MCP,
    reason:
      "MCP tools run on the caller's own agent, not on our Anthropic key, so gating it on ai-chat would break MCP on every self-host install (ADR 0038, corrections from phase 2).",
  },
];

/** Fastify adds HEAD beside GET and answers OPTIONS itself. Both inherit the hooks of the GET. */
const INHERITED_METHODS = new Set(["HEAD", "OPTIONS"]);

function isUnder(url: string, prefix: string): boolean {
  return url === prefix || url.startsWith(`${prefix}/`);
}

function methodsOf(route: Pick<RouteOptions, "method">): string[] {
  const methods = Array.isArray(route.method) ? route.method : [route.method];
  return methods.map((method) => String(method).toUpperCase());
}

/** One entry per method that is not HEAD or OPTIONS, with the feature the route declared. */
function describeRoutes(routes: readonly Pick<RouteOptions, "config" | "method" | "url">[]) {
  return routes.flatMap((route) =>
    methodsOf(route)
      .filter((method) => !INHERITED_METHODS.has(method))
      .map((method) => ({
        feature: route.config?.feature,
        gate: route.config?.featureGate,
        method,
        url: route.url,
      })),
  );
}

type Owner = OwnedPrefix & { id: FeatureId };

/** Every feature prefix a URL sits under, tagged with the feature that owns it. */
function ownersOf(url: string): Owner[] {
  const owners: Owner[] = [];
  for (const id of FEATURE_IDS) {
    for (const owned of FEATURE_PREFIXES[id]) {
      if (isUnder(url, owned.prefix)) {
        owners.push({ gate: owned.gate, id, prefix: owned.prefix });
      }
    }
  }
  return owners;
}

function isAllowedUngated(route: RouteKey): boolean {
  return UNGATED_UNDER_FEATURE_PREFIX.some(
    (allowed) => allowed.method === route.method && allowed.url === route.url,
  );
}

/**
 * Every way the route table can disagree with the prefix table. An empty list means it agrees.
 *
 * Exported shape is a plain function over route options, so the test can also run it on a
 * hand-built table and see it fail.
 */
function findViolations(routes: readonly Pick<RouteOptions, "config" | "method" | "url">[]) {
  const violations: string[] = [];

  for (const route of describeRoutes(routes)) {
    const label = `${route.method} ${route.url}`;
    const owners = ownersOf(route.url);

    if (owners.length === 0) {
      if (route.feature !== undefined) {
        violations.push(
          `${label} declares "${route.feature}" but sits under no prefix that feature owns. Add the prefix to FEATURE_PREFIXES, or remove the gate.`,
        );
      }
      continue;
    }

    if (isAllowedUngated(route)) {
      if (route.feature !== undefined) {
        violations.push(
          `${label} is listed as deliberately ungated but declares "${route.feature}". Remove it from UNGATED_UNDER_FEATURE_PREFIX, or remove the gate.`,
        );
      }
      continue;
    }

    // Longest prefix wins, so /webhooks/stripe is judged as a webhook and not as anything wider.
    const [owner] = [...owners].sort((left, right) => right.prefix.length - left.prefix.length);
    if (route.feature !== owner.id) {
      const declared = route.feature === undefined ? "no feature" : `"${route.feature}"`;
      violations.push(
        `${label} belongs to "${owner.id}" but declares ${declared}. Call registerFeatureGate(fastify, "${owner.id}") in its plugin.`,
      );
    } else if (route.gate !== owner.gate) {
      const remedy =
        owner.gate === "configured"
          ? "Use registerConfiguredFeatureGate for a provider callback."
          : "Use registerFeatureGate for a user-driven route.";
      violations.push(
        `${label} uses the "${route.gate}" gate and must use "${owner.gate}". ${remedy}`,
      );
    }
  }

  return violations;
}

let routeTable: Promise<RouteOptions[]> | undefined;

/** Builds the app once and returns the options of every route it registered. */
function walkRoutes(): Promise<RouteOptions[]> {
  routeTable ??= (async () => {
    loadTestEnv();
    const routes: RouteOptions[] = [];
    const { createTestApp } = await import("./create-test-app.js");
    const app = await createTestApp({
      onRoute: (route) => {
        routes.push(route);
      },
    });
    await app.close();
    return routes;
  })();
  return routeTable;
}

describe("feature routes", () => {
  it("declares a feature gate on every route a feature owns", async () => {
    const routes = await walkRoutes();

    // A walk that found nothing would pass for the wrong reason.
    const described = describeRoutes(routes);
    assert.ok(described.length > 100, `expected the full route table, got ${described.length}`);

    assert.deepEqual(findViolations(routes), []);
  });

  it("finds at least one route under every prefix a feature owns", async () => {
    const described = describeRoutes(await walkRoutes());

    for (const id of FEATURE_IDS) {
      for (const { prefix } of FEATURE_PREFIXES[id]) {
        assert.ok(
          described.some((route) => isUnder(route.url, prefix)),
          `no route sits under ${prefix}, so "${id}" owns a prefix that no longer exists`,
        );
      }
    }
  });

  it("gates the Stripe webhook on configuration and every other billing route on state", async () => {
    const described = describeRoutes(await walkRoutes());

    const webhook = described.filter((route) => isUnder(route.url, API_ROUTES.WEBHOOKS_STRIPE));
    assert.ok(webhook.length > 0);
    for (const route of webhook) {
      assert.deepEqual([route.feature, route.gate], ["billing", "configured"]);
    }

    const billing = described.filter(
      (route) => isUnder(route.url, API_ROUTES.SUBSCRIPTIONS) && !isAllowedUngated(route),
    );
    assert.ok(billing.length > 0);
    for (const route of billing) {
      assert.deepEqual([route.feature, route.gate], ["billing", "state"], route.url);
    }
  });

  it("leaves the deliberately ungated routes ungated, and says why", async () => {
    const described = describeRoutes(await walkRoutes());

    for (const allowed of UNGATED_UNDER_FEATURE_PREFIX) {
      const route = described.find(
        (candidate) => candidate.method === allowed.method && candidate.url === allowed.url,
      );
      assert.ok(route, `${allowed.method} ${allowed.url} is no longer registered`);
      assert.equal(route.feature, undefined, allowed.reason);
    }

    for (const { prefix, reason } of UNGATED_TREES) {
      const tree = described.filter((route) => isUnder(route.url, prefix));
      assert.ok(tree.length > 0, `no route sits under ${prefix}`);
      for (const route of tree) {
        assert.equal(route.feature, undefined, `${route.method} ${route.url}: ${reason}`);
      }
    }
  });

  it("names a route that uses the wrong gate kind, so the gate kinds are not one", () => {
    const violations = findViolations([
      {
        config: { feature: "billing", featureGate: "state" },
        method: "POST",
        url: API_ROUTES.WEBHOOKS_STRIPE,
      },
      {
        config: { feature: "billing", featureGate: "configured" },
        method: "POST",
        url: API_ROUTES.SUBSCRIPTIONS_CHECKOUT,
      },
    ]);

    assert.equal(violations.length, 2);
    assert.match(violations[0] ?? "", MUST_USE_CONFIGURED);
    assert.match(violations[1] ?? "", MUST_USE_STATE);
  });

  it("fails for a route under a feature prefix that declares no feature", () => {
    const violations = findViolations([
      { config: {}, method: "GET", url: `${API_ROUTES.CHAT}/new-endpoint` },
      { config: {}, method: "POST", url: `${API_ROUTES.GEOCODE}/anything` },
      { config: {}, method: "POST", url: API_ROUTES.SUBSCRIPTIONS_PORTAL },
      { config: {}, method: "POST", url: API_ROUTES.WEBHOOKS_STRIPE },
    ]);

    assert.equal(violations.length, 4);
    assert.match(violations[0] ?? "", CHAT_DECLARES_NONE);
    assert.match(violations[1] ?? "", BELONGS_TO_ADDRESS_LOOKUP);
    assert.match(violations[2] ?? "", BELONGS_TO_BILLING);
    assert.match(violations[3] ?? "", BELONGS_TO_BILLING);
  });

  it("fails for a route that declares the wrong feature, or one outside the feature's prefixes", () => {
    const violations = findViolations([
      {
        config: { feature: "billing", featureGate: "state" },
        method: "GET",
        url: `${API_ROUTES.CHAT}/sessions`,
      },
      {
        config: { feature: "ai-chat", featureGate: "state" },
        method: "GET",
        url: "/contacts",
      },
    ]);

    assert.equal(violations.length, 2);
    assert.match(violations[0] ?? "", CHAT_DECLARES_BILLING);
    assert.match(violations[1] ?? "", UNDER_NO_PREFIX);
  });

  it("does not fail GET /subscriptions for being ungated, and fails if someone gates it", () => {
    const ungated = findViolations([{ config: {}, method: "GET", url: API_ROUTES.SUBSCRIPTIONS }]);
    const gated = findViolations([
      {
        config: { feature: "billing", featureGate: "state" },
        method: "GET",
        url: API_ROUTES.SUBSCRIPTIONS,
      },
    ]);

    assert.deepEqual(ungated, []);
    assert.equal(gated.length, 1);
    assert.match(gated[0] ?? "", DELIBERATELY_UNGATED);
  });
});
