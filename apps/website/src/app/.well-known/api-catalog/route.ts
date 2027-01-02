import { API_CATALOG_CONTENT_TYPE, apiCatalogDocument, apiCatalogUrl } from "@/lib/api-catalog";
import { API_URL, WEBSITE_URL } from "@/lib/config";
import { discoveryCorsPreflight, withDiscoveryCors } from "@/lib/discovery-cors";

function catalogHeaders(): Record<string, string> {
  return withDiscoveryCors({
    "Cache-Control": "max-age=86400",
    "Content-Type": API_CATALOG_CONTENT_TYPE,
    Link: `<${apiCatalogUrl(WEBSITE_URL)}>; rel="api-catalog"`,
  });
}

function catalogBody(): string {
  return JSON.stringify(
    apiCatalogDocument({
      apiOrigin: API_URL,
      websiteOrigin: WEBSITE_URL,
    }),
  );
}

/** RFC 9727: GET returns the Linkset catalog. */
export function GET() {
  return new Response(catalogBody(), {
    headers: catalogHeaders(),
  });
}

/** RFC 9727: HEAD returns the same headers, including the api-catalog Link. */
export function HEAD() {
  return new Response(null, {
    headers: catalogHeaders(),
  });
}

/** Crawlers fetch the catalog cross-origin. */
export const OPTIONS = discoveryCorsPreflight;
