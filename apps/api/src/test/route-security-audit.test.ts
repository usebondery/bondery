import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loadTestEnv } from "./load-test-env.js";

loadTestEnv();

const { disableRouteSecurityAudit, enableRouteSecurityAudit, getRouteSecurityAudit } = await import(
  "../lib/platform/route-areas.js"
);

describe("route security audit", () => {
  it("stamps openApiArea on every route registered through area shells", async () => {
    enableRouteSecurityAudit();

    try {
      const { createTestApp } = await import("./create-test-app.js");
      await createTestApp();

      const audited = getRouteSecurityAudit();
      assert.ok(audited.length > 0, "expected shelled routes to be audited");

      const missingArea = audited.filter((route) => !route.openApiArea);
      assert.equal(
        missingArea.length,
        0,
        `routes missing openApiArea: ${missingArea.map((r) => [r.method, r.url].join(" ")).join(", ")}`,
      );

      const integrationRoutes = audited.filter((route) => route.openApiArea === "integration");
      const sessionRoutes = audited.filter((route) => route.openApiArea === "session");
      assert.ok(integrationRoutes.length > 0, "expected integration routes");
      assert.ok(sessionRoutes.length > 0, "expected session routes");

      const allowedAreas = new Set(["integration", "session", "internal", "bridge"]);
      const unexpected = audited.filter((route) => !allowedAreas.has(route.openApiArea));
      const unexpectedLabels = unexpected
        .map((route) => `${route.openApiArea} ${route.method} ${route.url}`)
        .join(", ");
      assert.equal(unexpected.length, 0, `unexpected openApiArea: ${unexpectedLabels}`);
    } finally {
      disableRouteSecurityAudit();
    }
  });
});
