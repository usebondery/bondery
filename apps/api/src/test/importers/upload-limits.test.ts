import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { IMPORT_UPLOAD_MAX_BYTES, IMPORT_UPLOAD_MAX_MIB } from "@bondery/schemas";
import { BYTES_PER_MIB, UPLOAD_LIMITS } from "../../lib/platform/config.js";

const IMPORT_ROUTE_LIMITS = [
  "bonderyExport",
  "instagramExport",
  "linkedinCsv",
  "thunderbirdCsv",
  "vcard",
] as const;

describe("import upload limits", () => {
  it("states one size in MiB and in bytes", () => {
    assert.equal(IMPORT_UPLOAD_MAX_BYTES, IMPORT_UPLOAD_MAX_MIB * BYTES_PER_MIB);
    assert.equal(Number.isInteger(IMPORT_UPLOAD_MAX_MIB), true);
  });

  for (const route of IMPORT_ROUTE_LIMITS) {
    it(`caps the ${route} route at the shared import size`, () => {
      // The webapp dropzones read the same constant. A route with its own number would accept
      // a file the dropzone refuses, or refuse a file the dropzone allows.
      assert.equal(UPLOAD_LIMITS[route], IMPORT_UPLOAD_MAX_BYTES);
    });
  }

  it("keeps the global multipart ceiling far below the import size", () => {
    assert.ok(UPLOAD_LIMITS.default < IMPORT_UPLOAD_MAX_BYTES);
  });
});
