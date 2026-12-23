/**
 * Ordered route registration table.
 * Order = published API doc order within shared tags (see docs/contributing/api-routes.mdx).
 * `area` selects the route shell (auth + openApiArea) in lib/platform/route-areas.ts.
 */

import { API_ROUTES } from "@bondery/helpers";
import { registerOAuthProvidersRoutes } from "../lib/auth/oauth-providers-routes.js";
import { registerBridgeManifestRoute } from "../lib/bridge/manifest-route.js";
import { registerDavHttpMethods } from "../lib/dav/protocol.js";
import { registerDocsRedirectRoutes } from "../lib/docs/redirect-routes.js";
import { registerHealthRoutes } from "../lib/health/routes.js";
import { registerMobileManifestRoute } from "../lib/mobile/manifest-route.js";
import type { AppFastifyInstance, AppRoutePlugin } from "../lib/platform/fastify-types.js";
import { registerFeaturesRoutes } from "../lib/platform/features-routes.js";
import {
  bridgeRoutes,
  davRoutes,
  integrationRoutes,
  internalRoutes,
  nativeSessionRoutes,
  openApiAreaRoutes,
  sessionRoutes,
} from "../lib/platform/route-areas.js";
import { bridgeDeviceRoutes } from "./bridge/index.js";
import { chatRoutes } from "./chat/index.js";
import { chatSessionRoutes } from "./chat/sessions.js";
import { contactIntegrationRoutes } from "./contacts/index.js";
import { contactSessionRoutes } from "./contacts/session-routes.js";
import { shareRoutes } from "./contacts/share/index.js";
import { davCollectionRoutes } from "./dav/index.js";
import { davOptionsRoutes } from "./dav/options.js";
import { davWellKnownRoutes } from "./dav/well-known.js";
import { extensionRoutes } from "./extension/index.js";
import { geocodeRoutes } from "./geocode/index.js";
import { groupRoutes } from "./groups/index.js";
import { instagramImportRoutes } from "./import/instagram/index.js";
import { linkedInImportRoutes } from "./import/linkedin/index.js";
import { thunderbirdImportRoutes } from "./import/thunderbird/index.js";
import { vcardImportRoutes } from "./import/vcard/index.js";
import { interactionRoutes } from "./interactions/index.js";
import { mcpRoutes } from "./mcp/index.js";
import { meApiKeysRoutes } from "./me/api-keys/index.js";
import { meBridgeDeviceRoutes, meBridgeListRoutes } from "./me/bridge/index.js";
import { meCarddavRoutes } from "./me/carddav/index.js";
import { meExportRoutes } from "./me/export/index.js";
import { meFeedbackRoutes } from "./me/feedback/index.js";
import { meImportRoutes } from "./me/import/index.js";
import { meRoutes } from "./me/index.js";
import { meInitializeRoutes } from "./me/initialize/index.js";
import { meMcpConsentsRoutes } from "./me/mcp-consents/index.js";
import { meOnboardingImportFollowupRoutes } from "./me/onboarding/import-followup.js";
import { meOnboardingRoutes } from "./me/onboarding/index.js";
import { meSessionRoutes } from "./me/session/index.js";
import { meSettingsRoutes } from "./me/settings/index.js";
import { meStepUpRoutes } from "./me/step-up/index.js";
import { cspReportRoutes } from "./security/csp-report.js";
import { subscriptionCheckoutRoutes } from "./subscriptions/checkout.js";
import { subscriptionRoutes } from "./subscriptions/index.js";
import { subscriptionPortalRoutes } from "./subscriptions/portal.js";
import { subscriptionSyncRoutes } from "./subscriptions/sync.js";
import { syncRoutes } from "./sync/index.js";
import { tagRoutes } from "./tags/index.js";
import { stripeWebhookRoutes } from "./webhooks/stripe.js";

type RouteMountArea =
  | "integration"
  | "session"
  | "nativeSession"
  | "bridge"
  | "internal"
  | "publicInternal"
  | "webhook"
  | "mcp"
  | "composite"
  | "dav"
  | "publicDav";

type RouteMount = {
  area: RouteMountArea;
  plugin: AppRoutePlugin;
  prefix: string;
};

const SHELLS: Record<RouteMountArea, (plugin: AppRoutePlugin) => AppRoutePlugin> = {
  /** OAuth JWT for the Bridge client, plus the version floor and device header. */
  bridge: bridgeRoutes,
  /** Plugin composes sub-shells internally (e.g. sync HTTP vs WS ticket auth). */
  composite: (plugin) => plugin,
  /** CardDAV behind HTTP Basic with a device key. */
  dav: davRoutes,
  integration: integrationRoutes,
  internal: internalRoutes,
  mcp: (plugin) => openApiAreaRoutes("internal", plugin),
  nativeSession: nativeSessionRoutes,
  /** CardDAV capability probe. OpenAPI-hidden, no auth hooks. */
  publicDav: (plugin) => openApiAreaRoutes("dav", plugin),
  /**
   * OpenAPI-hidden route with NO auth hooks. For endpoints a browser must
   * reach without a secret, such as CSP violation reports.
   */
  publicInternal: (plugin) => openApiAreaRoutes("internal", plugin),
  session: sessionRoutes,
  webhook: (plugin) => openApiAreaRoutes("internal", plugin),
};

/** Registration order is part of the public API documentation contract. */
const ROUTE_MOUNTS: RouteMount[] = [
  { area: "integration", plugin: contactIntegrationRoutes, prefix: API_ROUTES.CONTACTS },
  { area: "session", plugin: contactSessionRoutes, prefix: API_ROUTES.CONTACTS },
  {
    area: "integration",
    plugin: linkedInImportRoutes,
    prefix: API_ROUTES.CONTACTS_IMPORT_LINKEDIN,
  },
  {
    area: "integration",
    plugin: instagramImportRoutes,
    prefix: API_ROUTES.CONTACTS_IMPORT_INSTAGRAM,
  },
  { area: "integration", plugin: vcardImportRoutes, prefix: API_ROUTES.CONTACTS_IMPORT_VCARD },
  {
    area: "integration",
    plugin: thunderbirdImportRoutes,
    prefix: API_ROUTES.CONTACTS_IMPORT_THUNDERBIRD,
  },
  { area: "integration", plugin: groupRoutes, prefix: API_ROUTES.GROUPS },
  { area: "integration", plugin: tagRoutes, prefix: API_ROUTES.TAGS },
  { area: "integration", plugin: interactionRoutes, prefix: API_ROUTES.INTERACTIONS },
  { area: "integration", plugin: shareRoutes, prefix: API_ROUTES.CONTACTS_SHARE },
  { area: "integration", plugin: geocodeRoutes, prefix: API_ROUTES.GEOCODE },
  { area: "session", plugin: meRoutes, prefix: API_ROUTES.ME },
  { area: "session", plugin: meExportRoutes, prefix: API_ROUTES.ME_EXPORT },
  { area: "session", plugin: meImportRoutes, prefix: API_ROUTES.ME_IMPORT },
  { area: "session", plugin: meInitializeRoutes, prefix: API_ROUTES.ME_INITIALIZE },
  { area: "session", plugin: meSessionRoutes, prefix: API_ROUTES.ME_SESSION },
  { area: "session", plugin: meOnboardingRoutes, prefix: API_ROUTES.ME_ONBOARDING_COMPLETE },
  {
    area: "session",
    plugin: meOnboardingImportFollowupRoutes,
    prefix: API_ROUTES.ME_ONBOARDING_IMPORT_FOLLOWUP,
  },
  { area: "session", plugin: meSettingsRoutes, prefix: API_ROUTES.ME_SETTINGS },
  { area: "nativeSession", plugin: meStepUpRoutes, prefix: API_ROUTES.ME_STEP_UP },
  { area: "session", plugin: meFeedbackRoutes, prefix: API_ROUTES.ME_FEEDBACK },
  { area: "session", plugin: meBridgeListRoutes, prefix: API_ROUTES.ME },
  { area: "session", plugin: meApiKeysRoutes, prefix: API_ROUTES.ME_API_KEYS },
  { area: "session", plugin: meBridgeDeviceRoutes, prefix: API_ROUTES.ME },
  { area: "session", plugin: meCarddavRoutes, prefix: API_ROUTES.ME_CARDDAV },
  { area: "session", plugin: meMcpConsentsRoutes, prefix: API_ROUTES.ME_MCP_CONSENTS },
  { area: "mcp", plugin: mcpRoutes, prefix: API_ROUTES.MCP },
  { area: "composite", plugin: syncRoutes, prefix: API_ROUTES.SYNC },
  { area: "composite", plugin: extensionRoutes, prefix: API_ROUTES.EXTENSION },
  { area: "bridge", plugin: bridgeDeviceRoutes, prefix: API_ROUTES.BRIDGE },
  { area: "session", plugin: chatRoutes, prefix: API_ROUTES.CHAT },
  { area: "session", plugin: chatSessionRoutes, prefix: API_ROUTES.CHAT_SESSIONS },
  { area: "session", plugin: subscriptionRoutes, prefix: API_ROUTES.SUBSCRIPTIONS },
  {
    area: "session",
    plugin: subscriptionCheckoutRoutes,
    prefix: API_ROUTES.SUBSCRIPTIONS_CHECKOUT,
  },
  { area: "session", plugin: subscriptionPortalRoutes, prefix: API_ROUTES.SUBSCRIPTIONS_PORTAL },
  { area: "session", plugin: subscriptionSyncRoutes, prefix: API_ROUTES.SUBSCRIPTIONS_SYNC },
  { area: "webhook", plugin: stripeWebhookRoutes, prefix: API_ROUTES.WEBHOOKS_STRIPE },
  { area: "publicInternal", plugin: cspReportRoutes, prefix: API_ROUTES.SECURITY_CSP_REPORT },
];

/**
 * CardDAV routes. Mounted only when the `carddav` feature is available, so a deployment that
 * does not offer it answers 404 for `/dav/*` and `/.well-known/carddav`. The mount cannot be a
 * per-request gate like the other features: the `dav` shell authenticates in `onRequest`, so a
 * registered route would answer 401 and a Basic challenge before any gate could say 404.
 */
const CARDDAV_ROUTE_MOUNTS: RouteMount[] = [
  { area: "publicInternal", plugin: davWellKnownRoutes, prefix: API_ROUTES.WELL_KNOWN_CARDDAV },
  { area: "publicDav", plugin: davOptionsRoutes, prefix: API_ROUTES.DAV },
  { area: "dav", plugin: davCollectionRoutes, prefix: API_ROUTES.DAV },
];

export async function registerAllRoutes(fastify: AppFastifyInstance): Promise<void> {
  registerHealthRoutes(fastify);
  registerFeaturesRoutes(fastify);
  registerMobileManifestRoute(fastify);
  registerBridgeManifestRoute(fastify);
  registerDocsRedirectRoutes(fastify);
  registerOAuthProvidersRoutes(fastify);

  for (const { area, plugin, prefix } of ROUTE_MOUNTS) {
    await fastify.register(SHELLS[area](plugin), { prefix });
  }

  if (fastify.features.carddav.state === "available") {
    registerDavHttpMethods(fastify);
    for (const { area, plugin, prefix } of CARDDAV_ROUTE_MOUNTS) {
      await fastify.register(SHELLS[area](plugin), { prefix });
    }
  }
}

/** Exported for route-security CI checks. */
export { ROUTE_MOUNTS };
