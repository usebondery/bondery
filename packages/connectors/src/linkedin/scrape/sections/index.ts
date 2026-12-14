/**
 * The LinkedIn sections, in the order the orchestrator starts them when several are ready.
 *
 * Dependency graph (an arrow means "starts after the other settles"):
 *
 *   identity ──► location
 *   identity ──► bio
 *   workHistory
 *   education
 *
 * Identity starts the Voyager profile requests that location and bio read from, so they wait for
 * it and never send requests of their own. Work history and education need nothing from other
 * sections. A dependency orders sections. It passes no data, and a failed dependency does not
 * stop its dependents; only a `blocked` result stops the scrape.
 */

import type { SectionScraper } from "#linkedin/scrape/contract.js";
import { bioSection } from "#linkedin/scrape/sections/bio.js";
import { educationSection } from "#linkedin/scrape/sections/education.js";
import { identitySection } from "#linkedin/scrape/sections/identity.js";
import { locationSection } from "#linkedin/scrape/sections/memberLocation.js";
import { workHistorySection } from "#linkedin/scrape/sections/workHistory.js";

const LINKEDIN_SECTIONS: readonly SectionScraper<unknown>[] = [
  identitySection,
  workHistorySection,
  educationSection,
  locationSection,
  bioSection,
];

export { LINKEDIN_SECTIONS };
