import { API_ROUTES } from "@bondery/helpers";
import { readJson } from "@bondery/helpers/boundary";
import type { EnrichContactRequest, RedirectRequest } from "@bondery/schemas";
import { z } from "zod";
import { config } from "../../../config";
import { authenticatedFetch } from "../transport";

/**
 * Saving a scraped profile. The API downloads and stores the photo and company logos before it
 * answers.
 */
const ENRICH_TIMEOUT_MS = 120_000;

/**
 * The fields of a contact that the extension reads. An installed extension can be older or newer
 * than the API, so it does not check fields that it does not use.
 */
const contactPreviewSchema = z.object({
  avatar: z.string().nullish(),
  firstName: z.string().nullish(),
  id: z.string().min(1),
  lastName: z.string().nullish(),
});

const addPersonResponseSchema = z.object({
  contact: contactPreviewSchema,
  existed: z.boolean(),
});

const socialLookupSchema = z.object({
  contact: z
    .object({
      avatar: z.string().nullable(),
      firstName: z.string(),
      id: z.string().min(1),
      lastName: z.string().nullable(),
    })
    .optional(),
  exists: z.boolean(),
});

const contactDetailSchema = z.object({ contact: contactPreviewSchema });

export type AddPersonResponse = z.output<typeof addPersonResponseSchema>;
export type SocialLookupResult = z.output<typeof socialLookupSchema>;

export async function addOrFindPerson(data: RedirectRequest): Promise<AddPersonResponse> {
  const response = await authenticatedFetch(
    `${config.apiUrl}${API_ROUTES.EXTENSION}`,
    {
      body: JSON.stringify(data),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    },
    { timeoutMs: ENRICH_TIMEOUT_MS },
  );

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`API error ${response.status}: ${errorBody}`);
  }

  return readJson(response, addPersonResponseSchema, "POST extension contact");
}

export async function findPersonBySocial(
  platform: "instagram" | "linkedin" | "facebook",
  handle: string,
): Promise<SocialLookupResult> {
  const url = new URL(`${config.apiUrl}${API_ROUTES.CONTACTS}/by-social`);
  url.searchParams.set("platform", platform);
  url.searchParams.set("handle", handle);

  const response = await authenticatedFetch(url.toString(), {
    method: "GET",
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`API error ${response.status}: ${errorBody}`);
  }

  return readJson(response, socialLookupSchema, "GET contact by social");
}

export async function fetchPersonPreview(
  contactId: string,
): Promise<{ firstName: string; lastName: string | null; avatar: string | null }> {
  const response = await authenticatedFetch(`${config.apiUrl}${API_ROUTES.CONTACTS}/${contactId}`, {
    method: "GET",
  });

  if (!response.ok) {
    throw new Error(`API error ${response.status}`);
  }

  const { contact } = await readJson(response, contactDetailSchema, "GET contact");

  return {
    avatar: contact.avatar ?? null,
    firstName: contact.firstName ?? "Unknown",
    lastName: contact.lastName ?? null,
  };
}

export async function upsertLinkedInData(
  contactId: string,
  workHistory: Array<{
    title: string;
    companyName: string;
    companyLinkedinId?: string;
    startDate?: string;
    endDate?: string;
    employmentType?: string;
    location?: string;
  }>,
): Promise<void> {
  const response = await authenticatedFetch(
    `${config.apiUrl}${API_ROUTES.CONTACTS}/${contactId}/linkedin-data`,
    {
      body: JSON.stringify({ workHistory }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    },
    { timeoutMs: ENRICH_TIMEOUT_MS },
  );

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`API error ${response.status}: ${errorBody}`);
  }
}

export async function enrichPersonFromLinkedIn(
  contactId: string,
  data: EnrichContactRequest,
): Promise<void> {
  const response = await authenticatedFetch(
    `${config.apiUrl}${API_ROUTES.CONTACTS}/${contactId}/enrich`,
    {
      body: JSON.stringify(data),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    },
    { timeoutMs: ENRICH_TIMEOUT_MS },
  );

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`API error ${response.status}: ${errorBody}`);
  }
}
