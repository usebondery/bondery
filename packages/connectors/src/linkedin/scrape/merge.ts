/**
 * Builds the wire profile from section results.
 */

import type {
  ScrapedLinkedInProfile,
  SectionId,
  SectionResult,
} from "#linkedin/scrape/contract.js";
import type { EducationEntry } from "#linkedin/scrape/education.js";
import { displayNameFromLinkedInHandle, type SduiIdentity } from "#linkedin/scrape/sduiProfile.js";
import type { WorkEntry } from "#linkedin/scrape/workExperience.js";

function sectionValue<T>(
  results: ReadonlyMap<SectionId, SectionResult<unknown>>,
  id: SectionId,
): T | null {
  return (results.get(id)?.value as T | null | undefined) ?? null;
}

/**
 * Merges the section values. Identity is optional: when no section found a name, the handle
 * supplies one (`odalys-vrbova-3c9e41a7` becomes Odalys Vrbova).
 */
function mergeSections(
  handle: string,
  results: ReadonlyMap<SectionId, SectionResult<unknown>>,
): ScrapedLinkedInProfile {
  const identity = sectionValue<SduiIdentity>(results, "identity");
  const handleName = identity ? null : displayNameFromLinkedInHandle(handle);
  return {
    educationHistory: sectionValue<EducationEntry[]>(results, "education") ?? [],
    firstName: identity?.firstName ?? handleName?.firstName,
    headline: identity?.headline,
    lastName: identity?.lastName ?? handleName?.lastName,
    linkedinBio: sectionValue<string>(results, "bio") ?? undefined,
    location: sectionValue<string>(results, "location") ?? undefined,
    middleName: identity?.middleName ?? handleName?.middleName,
    profilePhotoUrl: identity?.profilePhotoUrl,
    workHistory: sectionValue<WorkEntry[]>(results, "workHistory") ?? [],
  };
}

export { mergeSections };
