import { GEOCODE_SUGGEST_MIN_QUERY_LENGTH } from "@bondery/helpers/address";
import { parseJson } from "@bondery/helpers/boundary";
import { buildGeocodeSuggestQuery } from "@bondery/helpers/geocode";
import { API_ROUTES } from "@bondery/helpers/globals/paths";
import { withDeadline } from "@bondery/helpers/http/fetch-with-deadline";
import type {
  Contact,
  ShareableField,
  UpdateUserSettingsInput,
  UserSettingsResponse,
} from "@bondery/schemas";
import { userSettingsResponseSchema } from "@bondery/schemas";
import { type GeocodeSuggestAddress, geocodeSuggestResponseSchema } from "@bondery/schemas/geocode";
import { File, UploadTask, UploadType } from "expo-file-system";
import { z } from "zod";
import { API_URL, normalizeMobileUrlForDevice } from "../config";
import {
  apiRequest,
  apiSend,
  getBearerHeaders,
  mobileFetch,
  throwApiResponseError,
} from "./transport";
import { throwTransportUnavailableError } from "./transport-unavailable-error";

/** A photo, over a slow phone connection. */
const UPLOAD_TIMEOUT_MS = 120_000;

const CONTENT_DISPOSITION_FILENAME_RE =
  /filename\*=UTF-8''(?<group1>[^;]+)|filename="(?<group2>[^"]+)"|filename=(?<group3>[^;]+)/iu;
const ALL_SHAREABLE_FIELDS: ShareableField[] = [
  "name",
  "avatar",
  "headline",
  "phones",
  "emails",
  "location",
  "linkedin",
  "instagram",
  "facebook",
  "website",
  "whatsapp",
  "signal",
  "addresses",
  "notes",
  "importantDates",
];

const uploadedPhotoSchema = z.object({ avatarUrl: z.string() });

function parseContentDispositionFilename(header: string | null): string | null {
  if (!header) {
    return null;
  }

  const match = header.match(CONTENT_DISPOSITION_FILENAME_RE);
  if (!match) {
    return null;
  }

  const raw = (match[1] ?? match[2] ?? match[3])?.trim();
  if (raw === undefined) {
    return null;
  }
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function sanitizeVCardFilename(filename: string): string {
  const base = filename
    .replace(/[/\\]/gu, "")
    .replace(/[^\w.\- ]/gu, "_")
    .trim();

  if (!base) {
    return "contact.vcf";
  }

  return base.toLowerCase().endsWith(".vcf") ? base : `${base}.vcf`;
}

export function buildContactVCardFilename(
  contact: Pick<Contact, "firstName" | "lastName">,
): string {
  const firstName = contact.firstName || "contact";
  const lastName = contact.lastName ?? "";
  return lastName ? `${firstName}_${lastName}.vcf` : `${firstName}.vcf`;
}

export async function fetchContactVCard(
  contactId: string,
  fallback?: Pick<Contact, "firstName" | "lastName">,
): Promise<{ content: string; filename: string }> {
  if (!API_URL) {
    throw new Error("BONDERY_PUBLIC_API_URL is not configured");
  }

  const authHeaders = await getBearerHeaders();
  const response = await mobileFetch(`${API_URL}${API_ROUTES.CONTACTS}/${contactId}/vcard`, {
    headers: authHeaders,
  });

  if (!response.ok) {
    const text = await response.text();
    await throwApiResponseError({
      bodyText: text,
      contentType: response.headers.get("content-type"),
      status: response.status,
    });
  }

  const content = await response.text();
  const headerFilename = parseContentDispositionFilename(
    response.headers.get("Content-Disposition"),
  );
  const filename = sanitizeVCardFilename(
    headerFilename ?? (fallback ? buildContactVCardFilename(fallback) : "contact.vcf"),
  );

  return { content, filename };
}

export async function uploadContactPhoto(
  id: string,
  uri: string,
  mimeType: string,
): Promise<{ avatarUrl: string }> {
  if (!API_URL) {
    throw new Error("BONDERY_PUBLIC_API_URL is not configured");
  }

  const authHeaders = await getBearerHeaders();

  let result: Awaited<ReturnType<UploadTask["uploadAsync"]>>;
  try {
    result = await withDeadline(
      (signal) =>
        new UploadTask(new File(uri), `${API_URL}${API_ROUTES.CONTACTS}/${id}/photo`, {
          fieldName: "file",
          headers: authHeaders,
          httpMethod: "POST",
          mimeType,
          signal,
          uploadType: UploadType.MULTIPART,
        }).uploadAsync(),
      { timeoutMs: UPLOAD_TIMEOUT_MS },
    );
  } catch (error) {
    throw await throwTransportUnavailableError(error);
  }

  if (result.status < 200 || result.status >= 300) {
    await throwApiResponseError({
      bodyText: result.body ?? "",
      status: result.status,
    });
  }

  const data = parseJson(result.body ?? "", uploadedPhotoSchema, "POST contact photo");
  return {
    avatarUrl: normalizeMobileUrlForDevice(data.avatarUrl),
  };
}

export async function deleteContactPhoto(id: string): Promise<void> {
  await apiSend(`${API_ROUTES.CONTACTS}/${id}/photo`, {
    method: "DELETE",
  });
}

export async function fetchSettings(): Promise<UserSettingsResponse> {
  const response = await apiRequest(API_ROUTES.ME_SETTINGS, userSettingsResponseSchema);

  return {
    ...response,
    data: {
      ...response.data,
      avatarUrl: response.data.avatarUrl
        ? normalizeMobileUrlForDevice(response.data.avatarUrl)
        : response.data.avatarUrl,
    },
  };
}

export async function updateSettings(input: UpdateUserSettingsInput): Promise<void> {
  await apiSend(API_ROUTES.ME_SETTINGS, {
    body: JSON.stringify(input),
    method: "PATCH",
  });
}

export async function deleteMyAccount(): Promise<void> {
  await apiSend(API_ROUTES.ME, {
    method: "DELETE",
  });
}

export async function fetchGeocodeSuggestions(
  query: string,
  mode: "address" | "place" = "address",
  signal?: AbortSignal,
): Promise<GeocodeSuggestAddress[]> {
  const trimmed = query.trim();
  if (trimmed.length < GEOCODE_SUGGEST_MIN_QUERY_LENGTH) {
    return [];
  }

  const { addresses } = await apiRequest(
    `${API_ROUTES.GEOCODE_SUGGEST}?${buildGeocodeSuggestQuery(trimmed, mode)}`,
    geocodeSuggestResponseSchema,
    { signal },
  );
  return addresses;
}

export async function shareContactEmail(input: {
  personId: string;
  recipientEmails: string[];
  message?: string;
}): Promise<void> {
  await apiSend(API_ROUTES.CONTACTS_SHARE, {
    body: JSON.stringify({
      message: input.message,
      personId: input.personId,
      recipientEmails: input.recipientEmails,
      selectedFields: ALL_SHAREABLE_FIELDS,
      sendCopy: true,
    }),
    method: "POST",
  });
}
