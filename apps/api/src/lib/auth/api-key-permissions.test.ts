import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { baPermissionsFromProduct, productPermissionFromBa } from "./api-key-permissions.js";

describe("productPermissionFromBa", () => {
  it("reads the object and the stored JSON text", () => {
    for (const permission of ["full", "read"] as const) {
      const stored = baPermissionsFromProduct(permission);
      assert.equal(productPermissionFromBa(stored), permission);
      assert.equal(productPermissionFromBa(JSON.stringify(stored)), permission);
    }
  });

  it("gives the read scope for a value of another shape", () => {
    const [resource = ""] = Object.keys(baPermissionsFromProduct("full"));
    // A string has `includes` too, so "not-full" must not pass for the action "full".
    for (const bad of [null, "", "{", "[]", 7, { [resource]: "not-full" }, { other: ["full"] }]) {
      assert.equal(productPermissionFromBa(bad), "read", JSON.stringify(bad));
    }
  });
});
