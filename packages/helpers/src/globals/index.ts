export type { LegalEntity } from "#globals/company.js";
export { formatLegalAddressLine, LEGAL_ENTITY } from "#globals/company.js";
export { IMPORTANT_DATE_TYPE_META } from "#globals/important-dates.js";
export type { MobileContactsRouteParams, MobileGroupIdParam } from "#globals/mobile-query.js";
export {
  contactsPathWithGroupId,
  MOBILE_GROUP_ID_PARAM,
  MOBILE_ROUTES,
  parseMobileGroupIdParam,
  parseMobileQueryParam,
} from "#globals/mobile-query.js";
export {
  API_ROUTES,
  BETTER_AUTH_BASE_PATH,
  BETTER_AUTH_PROTECTED_RESOURCE_METADATA_PATH,
  BONDERY_STEP_UP_HEADER,
  betterAuthAuthorizationServerMetadataPath,
  betterAuthAuthorizationServerMetadataPaths,
  betterAuthOpenIdConfigurationPath,
  betterAuthOpenIdConfigurationPaths,
  betterAuthPath,
  betterAuthProtectedResourceMetadataPaths,
  CHANGELOG_URL,
  CHATGPT_PLUGINS_URL,
  CHROME_EXTENSION_URL,
  CLAUDE_DIRECTORY_URL,
  DOCS_GITHUB_BLOB_BASE,
  formatMetadataTitle,
  GEMINI_CONNECTORS_URL,
  GITHUB_BLOB_BASE,
  GITHUB_DEFAULT_BRANCH,
  GITHUB_REPO_SLUG,
  GITHUB_REPO_URL,
  GITHUB_REPO_WEB_URL,
  GROK_CONNECTORS_URL,
  geminiConnectorUrl,
  HELP_DOCS_URL,
  hermesInstallUrl,
  IDEMPOTENCY_KEY_HEADER,
  METADATA_TITLE_DIVIDER,
  MIN_EXTENSION_VERSION,
  PUBLIC_ROADMAP_PLANE_URL,
  PWA_APP_NAME,
  publicOAuthDiscoveryPaths,
  ROADMAP_URL,
  SOCIAL_LINKS,
  STATUS_PAGE_URL,
  SUPPORT_EMAIL,
  toBffApiPath,
  WEBAPP_NAME,
  WEBAPP_ROUTES,
  WEBSITE_ROUTES,
} from "#globals/paths.js";
export { SOCIAL_PLATFORM_URL_DETAILS } from "#globals/social-platform-urls.js";
export type { NextAction } from "#globals/webapp-query.js";
export {
  NEXT_ACTION_PARAM,
  NEXT_ACTIONS,
  parseTagIdsQueryParam,
  routePersonWithNextAction,
  serializeTagIdsQueryParam,
  TAG_IDS_QUERY_PARAM,
} from "#globals/webapp-query.js";
