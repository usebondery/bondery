/**
 * Builds the Apple setup profile for a CardDAV account. iOS, iPadOS and macOS install the
 * file and create the account with no typing.
 *
 * The keys follow Apple's `com.apple.carddav.account` payload: `CardDAVHostName` is required,
 * the rest are optional. `CardDAVPrincipalURL` is ignored on macOS. The file holds the device
 * password, so the browser builds it from the one-time reveal and nothing stores it.
 */

const MOBILECONFIG_FILE_NAME = "Bondery-CardDAV.mobileconfig";
const MOBILECONFIG_MIME_TYPE = "application/x-apple-aspen-config";

/** How long the profile's Blob URL stays valid after the download starts. */
const BLOB_URL_REVOKE_DELAY_MS = 10_000;

const PROFILE_IDENTIFIER_PREFIX = "com.usebondery.carddav";
const PAYLOAD_VERSION = 1;
const ACCOUNT_DESCRIPTION = "Bondery";
const ORGANIZATION = "Bondery";

// Characters XML 1.0 cannot carry. A password with one would be corrupted silently, so the
// builder throws. The class is built from code points so no raw control character sits in the source.
const chr = String.fromCharCode;
const XML_INVALID_CHARS = new RegExp(
  `[${chr(0x0)}-${chr(0x8)}${chr(0xb)}${chr(0xc)}${chr(0xe)}-${chr(0x1f)}${chr(0xff_fe)}${chr(0xff_ff)}]`,
  "u",
);

const XML_ESCAPES: Record<string, string> = {
  "'": "&apos;",
  '"': "&quot;",
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
};

const XML_SPECIAL_CHARS = /["&'<>]/gu;

interface MobileconfigInput {
  password: string;
  /** The `serverUrl` the API returned. The host, port and path come from it. */
  serverUrl: string;
  username: string;
  /** Source of payload UUIDs. Tests pass a fixed one. */
  uuid?: () => string;
}

function escapeXml(value: string): string {
  if (XML_INVALID_CHARS.test(value)) {
    throw new Error("Value has a character that XML cannot hold");
  }
  return value.replace(XML_SPECIAL_CHARS, (char) => XML_ESCAPES[char] ?? char);
}

function stringEntry(key: string, value: string): string {
  return `<key>${key}</key><string>${escapeXml(value)}</string>`;
}

function boolEntry(key: string, value: boolean): string {
  return `<key>${key}</key><${value ? "true" : "false"}/>`;
}

function integerEntry(key: string, value: number): string {
  return `<key>${key}</key><integer>${Math.trunc(value)}</integer>`;
}

function resolvePort(url: URL): number {
  if (url.port) {
    return Number(url.port);
  }
  return url.protocol === "https:" ? 443 : 80;
}

function resolvePrincipalPath(url: URL, username: string): string {
  const base = url.pathname.endsWith("/") ? url.pathname : `${url.pathname}/`;
  return `${base}principals/${encodeURIComponent(username)}/`;
}

/** Returns the `.mobileconfig` plist as a string. Throws on a bad `serverUrl`. */
function buildMobileconfig({
  password,
  serverUrl,
  username,
  uuid = () => crypto.randomUUID(),
}: MobileconfigInput): string {
  const url = new URL(serverUrl);
  // One identifier per account, so a new profile replaces the old one after a rotate.
  const identifier = `${PROFILE_IDENTIFIER_PREFIX}.${username}`;

  const account = [
    stringEntry("CardDAVAccountDescription", ACCOUNT_DESCRIPTION),
    stringEntry("CardDAVHostName", url.hostname),
    stringEntry("CardDAVPassword", password),
    stringEntry("CardDAVPrincipalURL", resolvePrincipalPath(url, username)),
    integerEntry("CardDAVPort", resolvePort(url)),
    boolEntry("CardDAVUseSSL", url.protocol === "https:"),
    stringEntry("CardDAVUsername", username),
    stringEntry("PayloadDescription", "Syncs your Bondery contacts with this device."),
    stringEntry("PayloadDisplayName", "Bondery"),
    stringEntry("PayloadIdentifier", `${identifier}.account`),
    stringEntry("PayloadOrganization", ORGANIZATION),
    stringEntry("PayloadType", "com.apple.carddav.account"),
    stringEntry("PayloadUUID", uuid().toUpperCase()),
    integerEntry("PayloadVersion", PAYLOAD_VERSION),
  ].join("");

  const profile = [
    `<key>PayloadContent</key><array><dict>${account}</dict></array>`,
    stringEntry("PayloadDescription", "Adds the Bondery address book to Contacts."),
    stringEntry("PayloadDisplayName", "Bondery CardDAV"),
    stringEntry("PayloadIdentifier", identifier),
    stringEntry("PayloadOrganization", ORGANIZATION),
    stringEntry("PayloadType", "Configuration"),
    stringEntry("PayloadUUID", uuid().toUpperCase()),
    integerEntry("PayloadVersion", PAYLOAD_VERSION),
  ].join("");

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    `<plist version="1.0"><dict>${profile}</dict></plist>`,
    "",
  ].join("\n");
}

/**
 * Saves the profile through a temporary link. Safari starts reading a Blob URL after the click
 * returns, and a revoke in the same tick can cancel the download, so the revoke waits.
 */
function downloadMobileconfig(contents: string): void {
  const blob = new Blob([contents], { type: MOBILECONFIG_MIME_TYPE });
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = MOBILECONFIG_FILE_NAME;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), BLOB_URL_REVOKE_DELAY_MS);
}

export {
  buildMobileconfig,
  downloadMobileconfig,
  escapeXml,
  MOBILECONFIG_FILE_NAME,
  MOBILECONFIG_MIME_TYPE,
  type MobileconfigInput,
};
