const TRAILING_SLASHES_RE = /\/+$/u;

/**
 * API section appended to `llms.txt`.
 *
 * The docs index lists pages only. Agents that start at `llms.txt` still need
 * the OpenAPI YAML and the RFC 9727 catalog.
 */
export function llmsApiDiscoverySection(websiteOrigin: string): string {
  const origin = websiteOrigin.replace(TRAILING_SLASHES_RE, "");

  return [
    "",
    "## API",
    "",
    `- [OpenAPI](${origin}/openapi.yaml): OpenAPI 3 description of the Bondery REST API.`,
    `- [API catalog](${origin}/.well-known/api-catalog): RFC 9727 catalog of Bondery APIs.`,
  ].join("\n");
}
