import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveOAuthProviderSnapshot } from "./oauth-provider-config.js";

describe("resolveOAuthProviderSnapshot", () => {
  it("omits unconfigured providers from socialProviders", () => {
    const snapshot = resolveOAuthProviderSnapshot({
      BONDERY_PRIVATE_AUTH_GITHUB_CLIENT_ID: "gh-id",
      BONDERY_PRIVATE_AUTH_GITHUB_CLIENT_SECRET: "gh-secret",
      BONDERY_PRIVATE_AUTH_LINKEDIN_CLIENT_ID: "  ",
      BONDERY_PRIVATE_AUTH_LINKEDIN_CLIENT_SECRET: "li-secret",
    });

    assert.deepEqual(snapshot.socialProviders, {
      github: { clientId: "gh-id", clientSecret: "gh-secret" },
    });
    assert.equal("linkedin" in snapshot.socialProviders, false);
  });

  it("reports email as unconfigured when no SMTP env is set", () => {
    assert.equal(resolveOAuthProviderSnapshot({}).isEmailConfigured, false);
  });
});
