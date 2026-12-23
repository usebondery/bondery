/**
 * Deterministic, deployment-only OAuth client/resource provisioning.
 *
 * Upserts first-party OAuth clients through Prisma (not Better Auth HTTP admin).
 * See scripts/provision-oauth-clients.ts for usage notes.
 */
import { createHash } from "node:crypto";
import { prisma } from "@bondery/db";
import {
  assertDistinctFirstPartyOAuthClientIds,
  BRIDGE_OAUTH_CLIENT_ID,
} from "@bondery/helpers/env/oauth-client-ids";
import { generateId } from "@bondery/helpers/ids";
import {
  MCP_OAUTH_SCOPES,
  OAUTH_PROVIDER_SCOPES,
  resolveApiResourceIdentifiers,
  resolveMcpResourceIdentifiers,
} from "../auth/auth-public.js";
import { chromeExtensionRedirectUris } from "./chrome-extension-redirect-uris.js";
import { disableDcrOAuthClients } from "./disable-dcr-oauth-clients.js";

const TRAILING_SLASHES_PATTERN = /\/+$/u;

function resolveWebappOrigin(): string {
  const origin = (process.env["BONDERY_PUBLIC_WEBAPP_URL"] ?? "").replace(
    TRAILING_SLASHES_PATTERN,
    "",
  );
  if (!origin) {
    throw new Error("BONDERY_PUBLIC_WEBAPP_URL is not set");
  }
  return origin;
}

function resolveExtensionRedirectUris(): string[] {
  const extensionId = process.env["BONDERY_INFRA_CHROME_EXTENSION_ID"]?.trim();
  if (!extensionId) {
    throw new Error("BONDERY_INFRA_CHROME_EXTENSION_ID is not set");
  }
  return chromeExtensionRedirectUris(extensionId);
}

async function upsertResourceLink(clientId: string, resourceId: string): Promise<void> {
  const existing = await prisma.oauthClientResource.findFirst({ where: { clientId, resourceId } });
  if (existing) {
    return;
  }
  await prisma.oauthClientResource.create({
    data: { clientId, id: generateId(), resourceId },
  });
}

function resolveWebappRedirectUris(): string[] {
  const origin = resolveWebappOrigin();
  const uris = new Set<string>([`${origin}/auth/oauth-callback`]);

  try {
    const url = new URL(origin);
    const port = url.port ? `:${url.port}` : "";
    if (url.hostname === "localhost") {
      uris.add(`${url.protocol}//127.0.0.1${port}/auth/oauth-callback`);
    } else if (url.hostname === "127.0.0.1") {
      uris.add(`${url.protocol}//localhost${port}/auth/oauth-callback`);
    }
  } catch {
    // Keep single redirect URI when origin is malformed.
  }

  return [...uris];
}

function resourceIdList(resourceId: string | readonly string[]): string[] {
  return typeof resourceId === "string" ? [resourceId] : [...resourceId];
}

/**
 * Registered redirect has no port.
 * Better Auth strips the port on loopback when `applicationType` is not `web`
 * (RFC 8252 §7.3). The `type` column is the same native class.
 */
const BRIDGE_REDIRECT_URI = "http://127.0.0.1/oauth/callback";
const BRIDGE_CLIENT_NAME = "Bondery Bridge";

function bridgeClientFields() {
  return {
    applicationType: "native" as const,
    clientSecret: null,
    disabled: false,
    grantTypes: ["authorization_code", "refresh_token"],
    name: BRIDGE_CLIENT_NAME,
    public: true,
    redirectUris: [BRIDGE_REDIRECT_URI],
    requirePKCE: true,
    responseTypes: ["code"],
    scopes: [...OAUTH_PROVIDER_SCOPES],
    skipConsent: false,
    tokenEndpointAuthMethod: "none" as const,
    type: "native" as const,
  };
}

function sameStringList(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

type BridgeClientRow = {
  applicationType: string | null;
  clientSecret: string | null;
  disabled: boolean;
  grantTypes: string[];
  name: string | null;
  public: boolean | null;
  redirectUris: string[];
  requirePKCE: boolean | null;
  responseTypes: string[];
  scopes: string[];
  skipConsent: boolean | null;
  tokenEndpointAuthMethod: string | null;
  type: string | null;
};

function bridgeClientMatches(row: BridgeClientRow): boolean {
  const desired = bridgeClientFields();
  return (
    row.applicationType === desired.applicationType &&
    row.clientSecret === null &&
    row.disabled === false &&
    sameStringList(row.grantTypes, desired.grantTypes) &&
    row.name === desired.name &&
    row.public === true &&
    sameStringList(row.redirectUris, desired.redirectUris) &&
    row.requirePKCE === true &&
    sameStringList(row.responseTypes, desired.responseTypes) &&
    sameStringList(row.scopes, desired.scopes) &&
    row.skipConsent === false &&
    row.tokenEndpointAuthMethod === desired.tokenEndpointAuthMethod &&
    row.type === desired.type
  );
}

export function hashOAuthClientSecret(secret: string): string {
  return createHash("sha256").update(Buffer.from(secret, "utf8")).digest("base64url");
}

export async function provisionWebappClient(resourceId: string | readonly string[]): Promise<void> {
  const clientId = process.env["BONDERY_PUBLIC_WEBAPP_OAUTH_CLIENT_ID"]?.trim();
  const clientSecret = process.env["BONDERY_PRIVATE_WEBAPP_OAUTH_CLIENT_SECRET"]?.trim();
  if (!clientId || !clientSecret) {
    throw new Error(
      "BONDERY_PUBLIC_WEBAPP_OAUTH_CLIENT_ID and BONDERY_PRIVATE_WEBAPP_OAUTH_CLIENT_SECRET must both be set",
    );
  }

  const redirectUris = resolveWebappRedirectUris();
  const hashedSecret = hashOAuthClientSecret(clientSecret);

  await prisma.oauthClient.upsert({
    create: {
      clientId,
      clientSecret: hashedSecret,
      enableEndSession: true,
      grantTypes: ["authorization_code", "refresh_token"],
      id: generateId(),
      name: "Bondery Webapp (BFF)",
      public: false,
      redirectUris,
      requirePKCE: true,
      responseTypes: ["code"],
      scopes: [...OAUTH_PROVIDER_SCOPES],
      skipConsent: true,
      tokenEndpointAuthMethod: "client_secret_post",
      type: "web",
    },
    update: {
      clientSecret: hashedSecret,
      disabled: false,
      enableEndSession: true,
      grantTypes: ["authorization_code", "refresh_token"],
      name: "Bondery Webapp (BFF)",
      public: false,
      redirectUris,
      requirePKCE: true,
      responseTypes: ["code"],
      scopes: [...OAUTH_PROVIDER_SCOPES],
      skipConsent: true,
      tokenEndpointAuthMethod: "client_secret_post",
      type: "web",
    },
    where: { clientId },
  });

  const resourceIds = resourceIdList(resourceId);
  for (const id of resourceIds) {
    await upsertResourceLink(clientId, id);
  }
  console.log(
    `Provisioned webapp OAuth client ${clientId} (redirect_uris: ${redirectUris.join(", ")}; resources: ${resourceIds.join(", ")})`,
  );
}

/**
 * Public native OAuth client for the Bondery Bridge.
 * A second call writes nothing when the stored row already matches.
 */
export async function provisionBridgeClient(resourceId: string | readonly string[]): Promise<void> {
  const clientId = BRIDGE_OAUTH_CLIENT_ID;
  const fields = bridgeClientFields();
  const existing = await prisma.oauthClient.findUnique({
    select: {
      applicationType: true,
      clientSecret: true,
      disabled: true,
      grantTypes: true,
      name: true,
      public: true,
      redirectUris: true,
      requirePKCE: true,
      responseTypes: true,
      scopes: true,
      skipConsent: true,
      tokenEndpointAuthMethod: true,
      type: true,
    },
    where: { clientId },
  });

  if (!existing || !bridgeClientMatches(existing)) {
    await prisma.oauthClient.upsert({
      create: {
        ...fields,
        clientId,
        id: generateId(),
      },
      update: fields,
      where: { clientId },
    });
  }

  const resourceIds = resourceIdList(resourceId);
  for (const id of resourceIds) {
    await upsertResourceLink(clientId, id);
  }
  console.log(
    `Provisioned Bridge OAuth client ${clientId} (redirect_uris: ${BRIDGE_REDIRECT_URI}; resources: ${resourceIds.join(", ")})`,
  );
}

export async function provisionExtensionClient(
  resourceId: string | readonly string[],
): Promise<void> {
  const clientId = process.env["BONDERY_PUBLIC_OAUTH_CLIENT_ID"]?.trim();
  if (!clientId) {
    throw new Error("BONDERY_PUBLIC_OAUTH_CLIENT_ID is not set");
  }

  const redirectUris = resolveExtensionRedirectUris();

  await prisma.oauthClient.upsert({
    create: {
      clientId,
      clientSecret: null,
      grantTypes: ["authorization_code", "refresh_token"],
      id: generateId(),
      name: "Bondery Chrome Extension",
      public: true,
      redirectUris,
      requirePKCE: true,
      responseTypes: ["code"],
      scopes: [...OAUTH_PROVIDER_SCOPES],
      skipConsent: false,
      tokenEndpointAuthMethod: "none",
      type: "user-agent-based",
    },
    update: {
      disabled: false,
      grantTypes: ["authorization_code", "refresh_token"],
      name: "Bondery Chrome Extension",
      public: true,
      redirectUris,
      requirePKCE: true,
      responseTypes: ["code"],
      scopes: [...OAUTH_PROVIDER_SCOPES],
      tokenEndpointAuthMethod: "none",
      type: "user-agent-based",
    },
    where: { clientId },
  });

  const resourceIds = resourceIdList(resourceId);
  for (const id of resourceIds) {
    await upsertResourceLink(clientId, id);
  }
  console.log(
    `Provisioned extension OAuth client ${clientId} (redirect_uris: ${redirectUris.join(", ")}; resources: ${resourceIds.join(", ")})`,
  );
}

export async function resolveResourceId(): Promise<string> {
  const identifiers = resolveApiResourceIdentifiers();
  const [canonical] = identifiers;
  if (!canonical) {
    throw new Error("BONDERY_PUBLIC_API_URL is not set");
  }

  for (const identifier of identifiers) {
    await prisma.oauthResource.upsert({
      create: {
        allowedScopes: [...OAUTH_PROVIDER_SCOPES],
        id: generateId(),
        identifier,
        name: "Bondery API",
      },
      update: {
        allowedScopes: [...OAUTH_PROVIDER_SCOPES],
        disabled: false,
      },
      where: { identifier },
    });
  }

  return canonical;
}

/**
 * Upsert MCP resource rows (canonical + loopback aliases). First-party
 * clients are never linked here — CIMD clients pick MCP via discovery.
 * Linking REST clients to MCP would leak `mcp:*` onto webapp/extension tokens.
 */
export async function upsertMcpResources(): Promise<string> {
  const identifiers = resolveMcpResourceIdentifiers();
  const [canonical] = identifiers;
  if (!canonical) {
    throw new Error("BONDERY_PUBLIC_API_URL is not set");
  }

  for (const identifier of identifiers) {
    await prisma.oauthResource.upsert({
      create: {
        allowedScopes: [...MCP_OAUTH_SCOPES],
        id: generateId(),
        identifier,
        name: "Bondery MCP",
      },
      update: {
        allowedScopes: [...MCP_OAUTH_SCOPES],
        disabled: false,
      },
      where: { identifier },
    });
  }

  return canonical;
}

export async function provisionOAuthClients(): Promise<void> {
  assertDistinctFirstPartyOAuthClientIds();
  await resolveResourceId();
  await upsertMcpResources();
  const resourceIds = resolveApiResourceIdentifiers();
  await provisionWebappClient(resourceIds);
  await provisionExtensionClient(resourceIds);
  await provisionBridgeClient(resourceIds);
  await disableDcrOAuthClients();
}
