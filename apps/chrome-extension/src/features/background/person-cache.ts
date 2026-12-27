import { SOCIAL_PLATFORM_URL_DETAILS } from "@bondery/helpers";
import { isHostOrSubdomain } from "@bondery/helpers/security/host-match";
import { canonicalSocialHandle } from "@bondery/helpers/socials";
import { browser } from "wxt/browser";
import {
  addOrFindPerson,
  findPersonBySocial,
  type SocialLookupResult,
} from "../../lib/api/domains/contacts";
import { AuthRequiredError } from "../../lib/api/transport";
import { isAuthenticated } from "../../lib/auth";
import { extLog } from "../../lib/log";
import type {
  AddPersonRequest,
  PersonPreviewData,
  ScrapedProfileData,
} from "../../lib/messaging/types";
import { openWebappPersonTab } from "../../lib/navigation";
import { firstNonEmpty } from "../../lib/text";
import { backgroundState } from "./state";

const LINKEDIN_IN_PATHNAME_RE = /^\/in\/(?<group1>[^/?#]+)\/?$/u;
const SINGLE_PATH_SEGMENT_RE = /^\/(?<group1>[^/?#]+)\/?$/u;
const personExistenceCache = new Map<string, { result: SocialLookupResult; expiresAt: number }>();
const personExistenceLookupInFlight = new Map<string, Promise<SocialLookupResult | null>>();
const PERSON_EXISTENCE_CACHE_TTL_MS = 30_000;

function getPersonExistenceCacheKey(profile: ScrapedProfileData): string {
  const handle = canonicalSocialHandle(profile.platform, profile.handle) ?? profile.handle;
  return `${profile.platform}:${handle}`;
}

function clearPersonCaches(): void {
  personExistenceCache.clear();
  personExistenceLookupInFlight.clear();
}

function setPersonCacheEntry(cacheKey: string, result: SocialLookupResult): void {
  personExistenceCache.set(cacheKey, {
    expiresAt: Date.now() + PERSON_EXISTENCE_CACHE_TTL_MS,
    result,
  });
}

function parseProfileFromUrl(rawUrl?: string): ScrapedProfileData | null {
  if (!rawUrl) {
    return null;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    return null;
  }

  const { hostname, pathname } = parsedUrl;

  if (isHostOrSubdomain(hostname, SOCIAL_PLATFORM_URL_DETAILS.linkedin.domain)) {
    const linkedInMatch = pathname.match(LINKEDIN_IN_PATHNAME_RE);
    if (linkedInMatch?.[1]) {
      const handle = canonicalSocialHandle("linkedin", linkedInMatch[1]);
      if (!handle) {
        return null;
      }
      return {
        handle,
        platform: "linkedin",
      };
    }
  }

  if (isHostOrSubdomain(hostname, SOCIAL_PLATFORM_URL_DETAILS.instagram.domain)) {
    const instagramMatch = pathname.match(SINGLE_PATH_SEGMENT_RE);
    const reservedPaths = new Set([
      "explore",
      "reels",
      "stories",
      "direct",
      "accounts",
      "settings",
      "p",
      "reel",
    ]);

    if (instagramMatch?.[1] && !reservedPaths.has(instagramMatch[1].toLowerCase())) {
      const handle = canonicalSocialHandle("instagram", instagramMatch[1]);
      if (!handle) {
        return null;
      }
      return {
        handle,
        platform: "instagram",
      };
    }
  }

  return null;
}

async function getScrapedProfileFromTab(
  tabId: number,
  tabUrl?: string,
): Promise<ScrapedProfileData | null> {
  const requestScrapedProfile = async (): Promise<ScrapedProfileData | null> => {
    const profile = (await browser.tabs.sendMessage(tabId, {
      type: "GET_SCRAPED_PROFILE",
    })) as ScrapedProfileData | null;

    if (!profile?.platform || !profile.handle) {
      return null;
    }

    return profile;
  };

  try {
    const immediateProfile = await requestScrapedProfile();
    if (immediateProfile) {
      return immediateProfile;
    }

    await new Promise((resolve) => {
      setTimeout(resolve, 200);
    });

    const retryProfile = await requestScrapedProfile();
    if (retryProfile) {
      return retryProfile;
    }

    return parseProfileFromUrl(tabUrl);
  } catch {
    return parseProfileFromUrl(tabUrl);
  }
}

async function resolvePersonLookup(
  profile: ScrapedProfileData,
): Promise<SocialLookupResult | null> {
  const cacheKey = getPersonExistenceCacheKey(profile);
  const now = Date.now();
  const cached = personExistenceCache.get(cacheKey);

  if (cached && cached.expiresAt > now) {
    return cached.result;
  }

  const inFlight = personExistenceLookupInFlight.get(cacheKey);
  if (inFlight !== undefined) {
    return inFlight;
  }

  const lookupPromise = (async () => {
    try {
      const lookup = await findPersonBySocial(profile.platform, profile.handle);
      setPersonCacheEntry(cacheKey, lookup);
      return lookup;
    } catch (error) {
      if (error instanceof AuthRequiredError) {
        return null;
      }
      return null;
    } finally {
      personExistenceLookupInFlight.delete(cacheKey);
    }
  })();

  personExistenceLookupInFlight.set(cacheKey, lookupPromise);
  return lookupPromise;
}

async function resolvePersonExists(profile: ScrapedProfileData): Promise<boolean | null> {
  const lookup = await resolvePersonLookup(profile);
  if (!lookup) {
    return null;
  }
  return lookup.exists;
}

async function handleAddPerson(
  message: AddPersonRequest,
  sendResponse: (response: unknown) => void,
): Promise<void> {
  const { payload } = message;

  extLog.debug("[background] handleAddPerson called", {
    educationHistoryCount: payload.educationHistory?.length ?? 0,
    handle: payload.handle,
    platform: payload.platform,
    workHistoryCount: payload.workHistory?.length ?? 0,
  });

  const authenticated = await isAuthenticated();
  if (!authenticated) {
    extLog.debug("[background] handleAddPerson: not authenticated");
    sendResponse({
      payload: { error: "Not authenticated", requiresAuth: true, success: false },
      type: "ADD_PERSON_RESULT",
    });
    return;
  }

  try {
    const cacheKey = `${payload.platform}:${canonicalSocialHandle(payload.platform, payload.handle) ?? payload.handle}`;

    const result = await addOrFindPerson({
      [payload.platform]: payload.handle,
      educationHistory: payload.educationHistory,
      firstName: payload.firstName,
      headline: payload.headline,
      lastName: payload.lastName,
      linkedinBio: payload.linkedinBio,
      location: payload.location,
      middleName: payload.middleName,
      notes: payload.notes,
      profileImageUrl: payload.profileImageUrl,
      workHistory: payload.workHistory,
    });

    const { contact } = result;
    const contactId = contact.id;
    // biome-ignore lint/suspicious/noUnnecessaryConditions: response.json() is not validated at runtime, so a missing firstName must still fall back to the scraped name
    const firstName = contact.firstName ?? payload.firstName ?? payload.handle;

    extLog.debug("[background] addOrFindPerson result", {
      contactId,
      existed: result.existed,
    });

    if (result.existed) {
      const previewContact = {
        avatar: contact.avatar ?? payload.profileImageUrl ?? null,
        firstName,
        id: contactId,
        lastName: contact.lastName ?? payload.lastName ?? null,
      };

      setPersonCacheEntry(cacheKey, {
        contact: previewContact,
        exists: true,
      });

      const preview: PersonPreviewData = {
        avatar: contact.avatar ?? payload.profileImageUrl ?? null,
        contactId,
        firstName,
        handle: payload.handle,
        lastName: contact.lastName ?? payload.lastName ?? null,
        platform: payload.platform,
      };

      backgroundState.pendingPreview = preview;

      try {
        await browser.action.openPopup();
      } catch {
        await browser.action.setBadgeText({ text: "1" });
        await browser.action.setBadgeBackgroundColor({ color: "#4CAF50" });
      }

      sendResponse({
        payload: { contactId, existed: true, preview, success: true },
        type: "ADD_PERSON_RESULT",
      });
    } else {
      setPersonCacheEntry(cacheKey, {
        contact: {
          avatar: contact.avatar ?? payload.profileImageUrl ?? null,
          firstName,
          id: contactId,
          lastName: contact.lastName ?? payload.lastName ?? null,
        },
        exists: true,
      });

      await openWebappPersonTab(contactId);

      sendResponse({
        payload: { contactId, existed: false, success: true },
        type: "ADD_PERSON_RESULT",
      });
    }
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      sendResponse({
        payload: { error: error.message, requiresAuth: true, success: false },
        type: "ADD_PERSON_RESULT",
      });
    } else {
      extLog.error("[background] Add person error:", error);
      sendResponse({
        payload: {
          error: error instanceof Error ? error.message : "Failed to add person",
          success: false,
        },
        type: "ADD_PERSON_RESULT",
      });
    }
  }
}

async function handleActiveProfileContext(
  sendResponse: (response: unknown) => void,
): Promise<void> {
  const [activeTab] = await browser.tabs.query({ active: true, currentWindow: true });

  if (!activeTab?.id) {
    sendResponse({ payload: { supported: false }, type: "ACTIVE_PROFILE_CONTEXT_RESULT" });
    return;
  }

  const profile = await getScrapedProfileFromTab(activeTab.id, activeTab.url);

  if (!profile?.platform || !profile.handle) {
    sendResponse({ payload: { supported: false }, type: "ACTIVE_PROFILE_CONTEXT_RESULT" });
    return;
  }

  try {
    const lookup = await resolvePersonLookup(profile);

    if (!lookup) {
      sendResponse({
        payload: {
          existed: false,
          profile,
          supported: true,
        },
        type: "ACTIVE_PROFILE_CONTEXT_RESULT",
      });
      return;
    }

    if (lookup.exists && lookup.contact) {
      const preview: PersonPreviewData = {
        avatar: lookup.contact.avatar ?? profile.profileImageUrl ?? null,
        contactId: lookup.contact.id,
        firstName: firstNonEmpty(lookup.contact.firstName, profile.firstName) ?? profile.handle,
        handle: profile.handle,
        lastName: lookup.contact.lastName ?? profile.lastName ?? null,
        platform: profile.platform,
      };

      sendResponse({
        payload: {
          existed: true,
          preview,
          profile,
          supported: true,
        },
        type: "ACTIVE_PROFILE_CONTEXT_RESULT",
      });
      return;
    }

    sendResponse({
      payload: {
        existed: false,
        profile,
        supported: true,
      },
      type: "ACTIVE_PROFILE_CONTEXT_RESULT",
    });
  } catch (error) {
    if (error instanceof AuthRequiredError) {
      sendResponse({
        payload: {
          existed: false,
          profile,
          supported: true,
        },
        type: "ACTIVE_PROFILE_CONTEXT_RESULT",
      });
      return;
    }

    sendResponse({
      payload: {
        existed: false,
        profile,
        supported: true,
      },
      type: "ACTIVE_PROFILE_CONTEXT_RESULT",
    });
  }
}

export {
  clearPersonCaches,
  getPersonExistenceCacheKey,
  getScrapedProfileFromTab,
  handleActiveProfileContext,
  handleAddPerson,
  PERSON_EXISTENCE_CACHE_TTL_MS,
  parseProfileFromUrl,
  resolvePersonExists,
  resolvePersonLookup,
};
