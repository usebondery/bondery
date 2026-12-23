/**
 * Whether an AI message cap applies at all.
 *
 * ADR 0038 open question 1: billing off means no limit, because a self-hoster runs on their own
 * Anthropic key and pays Anthropic directly. These cases pin the decision point itself, with no
 * database, so a change to it fails here rather than only in the Postgres suite.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FEATURE_REGISTRY } from "@bondery/helpers/features";
import { featureSnapshotFor, fullyConfiguredFeatureEnv } from "./feature-snapshot.js";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const { FREE_MESSAGE_LIMIT, isAiQuotaEnforced, PREMIUM_MESSAGE_LIMIT } = await import(
  "../services/chat/quota.js"
);

describe("isAiQuotaEnforced", () => {
  it("enforces on a deployment that sells plans", () => {
    assert.equal(isAiQuotaEnforced(featureSnapshotFor(fullyConfiguredFeatureEnv())), true);
  });

  it("enforces nothing on a bare self-host, where no Stripe key is set", () => {
    assert.equal(isAiQuotaEnforced(featureSnapshotFor({})), false);
  });

  it("enforces nothing when the operator holds real keys and switched upgrades off", () => {
    const env = { ...fullyConfiguredFeatureEnv() };
    const switchKey = FEATURE_REGISTRY.billing.enabledBy;
    assert.ok(switchKey, "billing is expected to have an operator switch");
    env[switchKey] = "false";

    assert.equal(isAiQuotaEnforced(featureSnapshotFor(env)), false);
  });

  it("leaves the cloud allowances alone", () => {
    // Removing the cap where billing is off must not become a way to raise it where it applies.
    assert.equal(FREE_MESSAGE_LIMIT, 5);
    assert.equal(PREMIUM_MESSAGE_LIMIT, 300);
  });
});
