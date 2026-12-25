import { z } from "zod";

const BRIDGE_SEMVER_PATTERN = /^\d+\.\d+\.\d+$/u;
const BRIDGE_DOWNLOAD_URL_MAX_LENGTH = 2048;
const BRIDGE_SCOPE_MAX_LENGTH = 64;
const BRIDGE_DOWNLOADS_MAX = 8;

/** What a download opens with. It also tells the operating system: only `dmg` is for a Mac. */
const BRIDGE_DOWNLOAD_KINDS = ["microsoft-store", "appinstaller", "dmg"] as const;
type BridgeDownloadKind = (typeof BRIDGE_DOWNLOAD_KINDS)[number];

interface BridgeDownload {
  kind: BridgeDownloadKind;
  url: string;
}

interface BridgeManifestCapabilities {
  linkedinConnectionSync: boolean;
}

interface BridgeManifestOAuth {
  authorizationEndpoint: string;
  clientId: "bondery-bridge";
  issuer: string;
  revocationEndpoint: string;
  scopes: string[];
  tokenEndpoint: string;
}

interface BridgeManifest {
  apiBaseUrl: string;
  capabilities: BridgeManifestCapabilities;
  downloads: BridgeDownload[];
  minBridgeVersion: string;
  oauth: BridgeManifestOAuth;
  /** Origin of the webapp. The Bridge stores it, whatever address of this server was typed. */
  webappUrl: string;
}

const bridgeDownloadSchema = z
  .object({
    kind: z
      .enum(BRIDGE_DOWNLOAD_KINDS)
      .describe(
        "How this download installs: a Microsoft Store page, a Windows .appinstaller file, or a macOS disk image",
      ),
    url: z
      .string()
      .url()
      .max(BRIDGE_DOWNLOAD_URL_MAX_LENGTH)
      .describe("HTTPS URL of the Store page or the file"),
  })
  .meta({ title: "BridgeDownload" }) satisfies z.ZodType<BridgeDownload>;

const bridgeManifestCapabilitiesSchema = z
  .object({
    linkedinConnectionSync: z
      .boolean()
      .describe("True when this server accepts LinkedIn connection sync"),
  })
  .meta({ title: "BridgeManifestCapabilities" }) satisfies z.ZodType<BridgeManifestCapabilities>;

const bridgeManifestOAuthSchema = z
  .object({
    authorizationEndpoint: z.string().url().describe("OAuth 2.1 authorization endpoint"),
    clientId: z.literal("bondery-bridge").describe("OAuth client id of the Bridge"),
    issuer: z.string().url().describe("OAuth issuer identifier"),
    revocationEndpoint: z.string().url().describe("OAuth token revocation endpoint"),
    scopes: z
      .array(z.string().min(1).max(BRIDGE_SCOPE_MAX_LENGTH))
      .describe("Scopes the Bridge client may request"),
    tokenEndpoint: z.string().url().describe("OAuth token endpoint"),
  })
  .meta({ title: "BridgeManifestOAuth" }) satisfies z.ZodType<BridgeManifestOAuth>;

const BRIDGE_MANIFEST_EXAMPLE = {
  apiBaseUrl: "https://api.usebondery.com",
  capabilities: { linkedinConnectionSync: false },
  downloads: [],
  minBridgeVersion: "0.1.0",
  oauth: {
    authorizationEndpoint: "https://api.usebondery.com/auth/oauth2/authorize",
    clientId: "bondery-bridge",
    issuer: "https://api.usebondery.com/auth",
    revocationEndpoint: "https://api.usebondery.com/auth/oauth2/revoke",
    scopes: ["openid", "profile", "email", "offline_access", "api:access"],
    tokenEndpoint: "https://api.usebondery.com/auth/oauth2/token",
  },
  webappUrl: "https://app.usebondery.com",
} satisfies BridgeManifest;

const bridgeManifestSchema = z
  .object({
    apiBaseUrl: z.string().url().describe("Base URL of this Bondery API"),
    capabilities: bridgeManifestCapabilitiesSchema.describe(
      "Features this server offers the Bridge",
    ),
    downloads: z
      .array(bridgeDownloadSchema)
      .max(BRIDGE_DOWNLOADS_MAX)
      .describe("Places to get the Bridge. Empty until a Bridge release is published."),
    minBridgeVersion: z
      .string()
      .regex(BRIDGE_SEMVER_PATTERN, { error: "Expected semver X.Y.Z" })
      .describe("Oldest Bridge version this server accepts"),
    oauth: bridgeManifestOAuthSchema.describe("OAuth 2.1 endpoints for the Bridge client"),
    webappUrl: z
      .string()
      .url()
      .describe("Origin of the Bondery webapp that people open in a browser"),
  })
  .meta({ example: BRIDGE_MANIFEST_EXAMPLE }) satisfies z.ZodType<BridgeManifest>;

export type {
  BridgeDownload,
  BridgeDownloadKind,
  BridgeManifest,
  BridgeManifestCapabilities,
  BridgeManifestOAuth,
};
export {
  BRIDGE_DOWNLOAD_URL_MAX_LENGTH,
  BRIDGE_DOWNLOADS_MAX,
  BRIDGE_SCOPE_MAX_LENGTH,
  bridgeDownloadSchema,
  bridgeManifestCapabilitiesSchema,
  bridgeManifestOAuthSchema,
  bridgeManifestSchema,
};
