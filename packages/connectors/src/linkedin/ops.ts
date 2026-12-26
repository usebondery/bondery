/**
 * The four LinkedIn connector ops: session, baseline, discover and enrich.
 * Enrich reads a profile document fetched for that handle. The hidden webview is not on that page.
 */

import { linkedInProfileUrl } from "@bondery/helpers/platform/linkedin-handle";
import type {
  BridgeBaselineResult,
  BridgeDiscoverResult,
  BridgeEnrichResult,
  BridgeProtocolErrorCode,
  BridgeSessionResult,
} from "@bondery/schemas/bridge";
import {
  BRIDGE_DISPLAY_NAME_MAX_LENGTH,
  LINKEDIN_HANDLE_MAX_LENGTH,
} from "@bondery/schemas/bridge/limits";
import { discoverConnections, readBaseline } from "#linkedin/discover/connections.js";
import { photoUrlOf } from "#linkedin/photo.js";
import { createScrapeContext } from "#linkedin/scrape/context.js";
import type { ScrapeReport, SectionId, SectionStatus } from "#linkedin/scrape/contract.js";
import { scrapeSections } from "#linkedin/scrape/orchestrator.js";
import type { LinkedInHost } from "#linkedin/scrape/transport/types.js";
import { toApiWorkHistory } from "#linkedin/scrape/workExperience.js";
import { callVoyager } from "#linkedin/voyagerCall.js";

const ME_PATH = "/voyager/api/me";
/** The Bridge shows the picture small. */
const SESSION_PHOTO_MIN_WIDTH = 100;
const CHALLENGE_URL_RE = /\/checkpoint\b|\/challenge\b|login-challenge/iu;
const RESTRICTED_URL_RE = /account-restricted|\/restricted\b/iu;

interface OpFailure {
  error: { code: BridgeProtocolErrorCode; message: string };
  ok: false;
}

type OpSuccess =
  | { ok: true; op: "baseline"; result: BridgeBaselineResult }
  | { ok: true; op: "discover"; result: BridgeDiscoverResult }
  | { ok: true; op: "enrich"; result: BridgeEnrichResult }
  | { ok: true; op: "session"; result: BridgeSessionResult };

type OpOutcome = OpFailure | OpSuccess;

interface MemberFields {
  entityUrn: string | null;
  firstName: string | null;
  kind: "mini" | "profile";
  lastName: string | null;
  photoUrl: string | null;
  publicIdentifier: string | null;
}

function recordOf(value: unknown): Record<string, unknown> | null {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function clip(value: string, max: number): string {
  return value.length <= max ? value : value.slice(0, max);
}

function failure(code: BridgeProtocolErrorCode, message: string): OpFailure {
  const text = message.trim();
  return {
    error: { code, message: text.length > 0 ? text : "The LinkedIn request failed." },
    ok: false,
  };
}

/** Scan statuses use snake_case. A reply error uses `SectionErrorCode`. */
function replyCode(
  status: "auth_required" | "network" | "throttled" | "timeout" | "unknown",
): BridgeProtocolErrorCode {
  if (status === "auth_required") {
    return "auth-required";
  }
  return status;
}

function accountGate(host: LinkedInHost): "challenge" | "restricted" | "signed_out" {
  const url = host.voyager.getReferrer();
  if (RESTRICTED_URL_RE.test(url)) {
    return "restricted";
  }
  if (CHALLENGE_URL_RE.test(url)) {
    return "challenge";
  }
  return "signed_out";
}

function publicIdentifierOf(pub: unknown, vanity: unknown): string | null {
  if (typeof pub === "string") {
    return pub;
  }
  if (typeof vanity === "string") {
    return vanity;
  }
  return null;
}

function memberFields(record: Record<string, unknown>, kind: MemberFields["kind"]): MemberFields {
  const urn = record["entityUrn"];
  const pub = record["publicIdentifier"];
  const vanity = record["vanityName"];
  const firstName = record["firstName"];
  const lastName = record["lastName"];
  return {
    entityUrn: typeof urn === "string" ? urn : null,
    firstName: typeof firstName === "string" ? firstName : null,
    kind,
    lastName: typeof lastName === "string" ? lastName : null,
    photoUrl: photoUrlOf(record, SESSION_PHOTO_MIN_WIDTH),
    publicIdentifier: publicIdentifierOf(pub, vanity),
  };
}

function membersOf(body: unknown): MemberFields[] {
  const root = recordOf(body);
  if (!root) {
    return [];
  }
  const members: MemberFields[] = [];
  const top = recordOf(root["miniProfile"]);
  if (top) {
    members.push(memberFields(top, "mini"));
  }
  const included = root["included"];
  if (!Array.isArray(included)) {
    return members;
  }
  for (const item of included) {
    const record = recordOf(item);
    if (!record) {
      continue;
    }
    const type = record["$type"];
    const name = typeof type === "string" ? type : "";
    if (name.includes("MiniProfile")) {
      members.push(memberFields(record, "mini"));
    } else if (name.endsWith("identity.profile.Profile")) {
      members.push(memberFields(record, "profile"));
    }
  }
  return members;
}

function signedInFrom(
  body: unknown,
): { displayName: string; photoUrl: string | null; publicIdentifier: string } | null {
  const members = membersOf(body);
  const data = recordOf(recordOf(body)?.["data"]);
  const pointer = data?.["*miniProfile"];
  const pointed =
    typeof pointer === "string" ? members.find((item) => item.entityUrn === pointer) : undefined;
  const member = pointed ?? members.find((item) => item.kind === "mini") ?? members[0];
  if (!member?.publicIdentifier) {
    return null;
  }
  const publicIdentifier = member.publicIdentifier.trim().normalize("NFC");
  if (publicIdentifier.length === 0 || publicIdentifier.length > LINKEDIN_HANDLE_MAX_LENGTH) {
    return null;
  }
  const display = `${member.firstName?.trim() ?? ""} ${member.lastName?.trim() ?? ""}`.trim();
  return {
    displayName: clip(
      display.length > 0 ? display : publicIdentifier,
      BRIDGE_DISPLAY_NAME_MAX_LENGTH,
    ),
    photoUrl: member.photoUrl?.startsWith("https:") ? member.photoUrl : null,
    publicIdentifier,
  };
}

/** Is a member signed in, and who are they. Uses Voyager `me`. */
async function session(host: LinkedInHost): Promise<OpOutcome> {
  const gate = accountGate(host);
  if (host.voyager.getCsrfToken() === null) {
    return { ok: true, op: "session", result: { status: gate } };
  }
  const response = await callVoyager(host, ME_PATH);
  if (response.kind === "auth_required") {
    return { ok: true, op: "session", result: { status: gate } };
  }
  if (response.kind === "throttled") {
    return failure("throttled", `LinkedIn answered ${response.status}.`);
  }
  if (response.kind !== "ok") {
    return failure(response.kind, response.message);
  }
  const member = signedInFrom(response.body);
  if (!member) {
    if (gate !== "signed_out") {
      return { ok: true, op: "session", result: { status: gate } };
    }
    return failure("parse-failed", "Voyager me did not include a public handle.");
  }
  const signedIn: BridgeSessionResult = {
    displayName: member.displayName,
    photoUrl: member.photoUrl,
    publicIdentifier: member.publicIdentifier,
    status: "signed_in",
  };
  return { ok: true, op: "session", result: signedIn };
}

/** One connections request. Returns the watermark and the page URNs. Imports nothing. */
async function baseline(host: LinkedInHost): Promise<OpOutcome> {
  const found = await readBaseline(host);
  if (found.status !== "ok") {
    return failure(replyCode(found.status), found.detail);
  }
  return {
    ok: true,
    op: "baseline",
    result: { recentUrns: found.recentUrns, watermarkMs: found.watermarkMs },
  };
}

/**
 * Connections newer than the watermark.
 * A throttle or a login wall returns the candidates read so far.
 * Those two stops keep the input watermark and the input URNs.
 */
async function discover(
  host: LinkedInHost,
  args: { recentUrns: string[]; watermarkMs: number | null },
): Promise<OpOutcome> {
  const found = await discoverConnections(host, args);
  if (found.status === "throttled" || found.status === "auth_required") {
    return {
      ok: true,
      op: "discover",
      result: {
        connections: found.connections,
        recentUrns: args.recentUrns.slice(),
        stopReason: found.status,
        watermarkMs: args.watermarkMs,
      },
    };
  }
  if (found.status !== "ok") {
    return failure(replyCode(found.status), found.detail);
  }
  return {
    ok: true,
    op: "discover",
    result: {
      connections: found.connections,
      recentUrns: found.recentUrns,
      stopReason: found.stopReason,
      watermarkMs: found.watermarkMs,
    },
  };
}

function sectionStatuses(report: ScrapeReport): Record<SectionId, SectionStatus> {
  const statuses: Record<SectionId, SectionStatus> = {
    bio: "failed",
    education: "failed",
    identity: "failed",
    location: "failed",
    workHistory: "failed",
  };
  for (const section of report.sections) {
    statuses[section.id] = section.status;
  }
  return statuses;
}

function enrichmentFrom(report: ScrapeReport): BridgeEnrichResult {
  const { merged } = report;
  return {
    completeness: report.completeness,
    educationHistory: merged.educationHistory,
    firstName: merged.firstName,
    headline: merged.headline,
    lastName: merged.lastName,
    linkedinBio: merged.linkedinBio,
    location: merged.location,
    middleName: merged.middleName,
    profileImageUrl: merged.profilePhotoUrl,
    sections: sectionStatuses(report),
    // The Bridge rejects a reply with a field the schema does not name.
    workHistory: toApiWorkHistory(merged.workHistory),
  };
}

/**
 * Presents `page` as the live document.
 * Section scrapers read `doc.current()`. The hidden webview is not on this profile, so they
 * must read the fetched page, and they must not scroll the webview.
 */
function hostOnDocument(host: LinkedInHost, page: Document): LinkedInHost {
  return {
    get debug() {
      return host.debug;
    },
    doc: {
      current: () => page,
      get: (url) => host.doc.get(url),
    },
    log: host.log,
    now: host.now,
    voyager: host.voyager,
  };
}

/** One profile: the fetched profile document, then the existing section scrape. */
async function enrich(host: LinkedInHost, handle: string): Promise<OpOutcome> {
  if (host.voyager.getCsrfToken() === null) {
    return failure("auth-required", "LinkedIn has no session cookie.");
  }
  try {
    const page = await host.doc.get(linkedInProfileUrl(handle));
    if (!page) {
      return failure("auth-required", "LinkedIn did not return the profile page.");
    }
    const report = await scrapeSections(createScrapeContext(hostOnDocument(host, page), handle));
    return { ok: true, op: "enrich", result: enrichmentFrom(report) };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return failure("timeout", "The profile request timed out.");
    }
    if (error instanceof TypeError) {
      return failure(
        "network",
        error.message.length > 0 ? error.message : "The profile request failed.",
      );
    }
    return failure(
      "unknown",
      error instanceof Error ? error.message : "The profile request failed.",
    );
  }
}

export type { OpOutcome };
export { baseline, discover, enrich, session };
