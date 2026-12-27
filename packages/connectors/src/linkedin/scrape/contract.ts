/**
 * The section contract. A section is one independently scraped part of a profile (identity, bio,
 * work history, ...). Each reports one of five statuses, so a caller can tell "the profile has no
 * such data" from "LinkedIn changed its markup" from "LinkedIn stopped answering".
 */

import type { EducationEntry } from "#linkedin/scrape/education.js";
import type { VoyagerCoverageRow, VoyagerDump } from "#linkedin/scrape/fetchDetails/voyagerDump.js";
import type { VoyagerProfile } from "#linkedin/scrape/fetchDetails/voyagerProfile.js";
import type { DocumentProvider, VoyagerTransport } from "#linkedin/scrape/transport/types.js";
import type { WorkEntry } from "#linkedin/scrape/workExperience.js";
import type { LogSink } from "#shared/log.js";

type SectionId = "identity" | "location" | "bio" | "workHistory" | "education";

/**
 * - `ok`: data found.
 * - `empty`: the page does not claim to have the section and no data was found.
 * - `blocked`: LinkedIn throttled the session or asked it to sign in. Retrying now makes it worse.
 * - `layout-drift`: the page claims to have the section, but no extractor found data.
 * - `failed`: the page cannot tell whether the section exists, and no data was found; or the
 *   section threw; or the deadline passed (`error.code` is `timeout`).
 */
type SectionStatus = "ok" | "empty" | "blocked" | "layout-drift" | "failed";

type SectionErrorCode =
  | "auth-required"
  | "throttled"
  | "section-absent"
  | "selector-miss"
  | "parse-failed"
  | "timeout"
  | "network"
  | "unknown";

interface SectionResult<T> {
  elapsedMs: number;
  /** Why the status is not `ok` or `empty`. */
  error?: { code: SectionErrorCode; message: string };
  /** Ids of the registry selectors that matched. Feeds drift reports and coverage tables. */
  hits: string[];
  id: SectionId;
  source: "voyager" | "dom" | "none";
  status: SectionStatus;
  value: T | null;
}

/** The wire shape the API accepts. The orchestrator builds it from the section results. */
interface ScrapedLinkedInProfile {
  educationHistory: EducationEntry[];
  firstName?: string;
  headline?: string;
  lastName?: string;
  linkedinBio?: string;
  location?: string;
  middleName?: string;
  profilePhotoUrl?: string;
  workHistory: WorkEntry[];
}

interface ScrapeReport {
  /**
   * Sections that are `ok` or `empty`, divided by the number of sections that ran or were
   * skipped. A profile that truly lacks a section (no education, say) is complete.
   */
  completeness: number;
  /** Sections that reported `layout-drift`. */
  drift: SectionId[];
  handle: string;
  merged: ScrapedLinkedInProfile;
  sections: SectionResult<unknown>[];
}

/**
 * Work that more than one section needs and that must happen once per scrape. The context owns
 * it, so it lives and dies with the scrape. The package keeps no module-level state.
 */
interface ScrapeMemo {
  /** One row per field, for the debug dump's coverage table. */
  coverage: VoyagerCoverageRow[];
  /**
   * The Voyager profile requests, sent once. Identity, bio, location, work history and education
   * all read the same response.
   */
  profile: { promise: Promise<VoyagerProfile>; settled?: VoyagerProfile } | null;
  /** The wait for LinkedIn's lazy-loaded Experience section. */
  sectionsLoaded: Promise<boolean> | null;
}

interface ScrapeContext {
  /** Epoch ms (from `now`) after which unfinished sections report `timeout`. */
  deadlineAt: number;
  doc: DocumentProvider;
  dump: VoyagerDump;
  handle: string;
  log: LogSink;
  memo: ScrapeMemo;
  net: VoyagerTransport;
  now: () => number;
  /** Scrolls to an absolute position. Absent on hosts without a visible page. */
  scrollTo?: (y: number) => void;
  /** Never request logos over the network. Logos in the response or the page still apply. */
  skipNetworkLogos: boolean;
}

interface SectionScraper<T> {
  /** Sections whose results must settle before this one starts. Order only; no data passes. */
  dependsOn: SectionId[];
  id: SectionId;
  /**
   * Does the page claim to have this section? An answer independent of the extractors.
   * `present` with no data is layout drift, not empty. Call it after the section loaded.
   */
  presence: (ctx: ScrapeContext) => "present" | "absent" | "unknown";
  scrape: (ctx: ScrapeContext) => Promise<SectionResult<T>>;
}

export type {
  ScrapeContext,
  ScrapedLinkedInProfile,
  ScrapeMemo,
  ScrapeReport,
  SectionErrorCode,
  SectionId,
  SectionResult,
  SectionScraper,
  SectionStatus,
};
