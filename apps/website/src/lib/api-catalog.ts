const TRAILING_SLASHES_RE = /\/+$/u;

/** RFC 9727 profile URI for an API catalog Linkset. */
const API_CATALOG_PROFILE = "https://www.rfc-editor.org/info/rfc9727";

/** RFC 9727 media type, including the catalog profile parameter. */
const API_CATALOG_CONTENT_TYPE = `application/linkset+json; profile="${API_CATALOG_PROFILE}"`;

type ApiCatalogLink = {
  href: string;
  type?: string;
};

type ApiCatalogContext = {
  anchor: string;
  item?: ApiCatalogLink[];
  "service-desc"?: ApiCatalogLink[];
  "service-doc"?: ApiCatalogLink[];
};

type ApiCatalogDocument = {
  linkset: ApiCatalogContext[];
};

function stripTrailingSlashes(value: string): string {
  return value.replace(TRAILING_SLASHES_RE, "");
}

/**
 * RFC 9727 catalog for the public REST API.
 *
 * `item` lists the API origin and the OpenAPI YAML. Agents that only follow
 * `item` still find the spec. `service-desc` is the RFC 8631 machine description.
 */
function apiCatalogDocument(options: {
  apiOrigin: string;
  websiteOrigin: string;
}): ApiCatalogDocument {
  const websiteOrigin = stripTrailingSlashes(options.websiteOrigin);
  const apiHref = `${stripTrailingSlashes(options.apiOrigin)}/`;
  const openApiHref = `${websiteOrigin}/openapi.yaml`;
  const docsHref = `${websiteOrigin}/docs/api`;

  return {
    linkset: [
      {
        anchor: `${websiteOrigin}/.well-known/api-catalog`,
        item: [{ href: apiHref }, { href: openApiHref, type: "application/yaml" }],
      },
      {
        anchor: apiHref,
        "service-desc": [{ href: openApiHref, type: "application/yaml" }],
        "service-doc": [{ href: docsHref, type: "text/html" }],
      },
    ],
  };
}

/** Absolute URL of the catalog on this website origin. */
function apiCatalogUrl(websiteOrigin: string): string {
  return `${stripTrailingSlashes(websiteOrigin)}/.well-known/api-catalog`;
}

export type { ApiCatalogDocument };
export { API_CATALOG_CONTENT_TYPE, API_CATALOG_PROFILE, apiCatalogDocument, apiCatalogUrl };
