import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  API_CATALOG_CONTENT_TYPE,
  API_CATALOG_PROFILE,
  apiCatalogDocument,
  apiCatalogUrl,
} from "./api-catalog.js";

const WEBSITE = "https://usebondery.com";
const API = "https://api.usebondery.com";

describe("apiCatalogDocument", () => {
  it("lists the API and the OpenAPI YAML, and strips trailing slashes", () => {
    const document = apiCatalogDocument({
      apiOrigin: `${API}/`,
      websiteOrigin: `${WEBSITE}/`,
    });

    assert.deepEqual(document, {
      linkset: [
        {
          anchor: `${WEBSITE}/.well-known/api-catalog`,
          item: [
            { href: `${API}/` },
            { href: `${WEBSITE}/openapi.yaml`, type: "application/yaml" },
          ],
        },
        {
          anchor: `${API}/`,
          "service-desc": [{ href: `${WEBSITE}/openapi.yaml`, type: "application/yaml" }],
          "service-doc": [{ href: `${WEBSITE}/docs/api`, type: "text/html" }],
        },
      ],
    });
  });

  it("uses the RFC 9727 Linkset media type", () => {
    assert.equal(
      API_CATALOG_CONTENT_TYPE,
      `application/linkset+json; profile="${API_CATALOG_PROFILE}"`,
    );
    assert.equal(apiCatalogUrl(`${WEBSITE}/`), `${WEBSITE}/.well-known/api-catalog`);
  });
});
