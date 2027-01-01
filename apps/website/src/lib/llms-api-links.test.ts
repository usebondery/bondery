import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { llmsApiDiscoverySection } from "./llms-api-links.js";

describe("llmsApiDiscoverySection", () => {
  it("links the OpenAPI YAML and the API catalog on the website origin", () => {
    assert.equal(
      llmsApiDiscoverySection("https://usebondery.com/"),
      [
        "",
        "## API",
        "",
        "- [OpenAPI](https://usebondery.com/openapi.yaml): OpenAPI 3 description of the Bondery REST API.",
        "- [API catalog](https://usebondery.com/.well-known/api-catalog): RFC 9727 catalog of Bondery APIs.",
      ].join("\n"),
    );
  });
});
