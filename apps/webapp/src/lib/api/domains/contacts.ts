import { buildApiErrorFromResponse, isApiError } from "@bondery/helpers/api";
import { API_ROUTES } from "@bondery/helpers/globals/paths";
import type {
  Activity,
  Contact,
  ContactRelationshipWithPeople,
  ContactSharePreviewResponse,
  ContactsFilter,
  CreateContactInput,
  DeleteContactsResponse,
  ExportContactsVcardRequest,
  GroupWithCount,
  ImportantDate,
  LinkedInDataResponse,
  MergeAvatarIdentityResponse,
  MergeContactsResponse,
  RelationshipType,
  Tag,
  UpdateContactInput,
} from "@bondery/schemas";
import {
  contactGroupsResponseSchema,
  contactRelationshipsResponseSchema,
  contactResponseSchema,
  contactSharePreviewResponseSchema,
  contactsListResponseSchema,
  contactsSelectableListResponseSchema,
  contactTagListResponseSchema,
  createContactResponseSchema,
  deleteContactsResponseSchema,
  importantDatesListResponseSchema,
  interactionsListResponseSchema,
  linkedInDataResponseSchema,
  mapAddressPinsResponseSchema,
  mapPinsResponseSchema,
  mergeAvatarIdentityResponseSchema,
  mergeContactsResponseSchema,
  photoUploadResponseSchema,
  relationshipGraphResponseSchema,
} from "@bondery/schemas";
import {
  applyTransportResponsePolicy,
  clientApiFetch,
  clientApiJson,
  clientApiSend,
} from "@/lib/api/client";
import { BULK_TIMEOUT_MS, UPLOAD_TIMEOUT_MS } from "@/lib/api/requestTimeouts";
import {
  buildContactDetailPath,
  buildContactGroupsPath,
  buildContactImportantDatesPath,
  buildContactInteractionsPath,
  buildContactLinkedInDataPath,
  buildContactRelationshipsPath,
  buildContactsListPath,
  buildContactsSelectPath,
  buildContactTagsPath,
  buildMapPinsPath,
  buildRelationshipGraphPath,
  type ContactInteractionsParams,
  type ContactsDataResult,
  type ContactsListParams,
  type ContactsSelectableDataResult,
  type MapAddressPinsResult,
  type MapContactPinsResult,
  type MapPinsBounds,
  type MapPinsMode,
  normalizeContactsList,
  normalizeContactsSelectableList,
  parseContactDetail,
  parseContactGroups,
  parseContactImportantDates,
  parseContactInteractions,
  parseContactRelationships,
  parseContactTags,
  parseMapAddressPins,
  parseMapContactPins,
  parseRelationshipGraph,
  type RelationshipGraphResult,
} from "@/lib/api/resources/contacts";
import type { AvatarPreset } from "@/lib/contacts/avatarParams";

async function postMergeContacts(body: Record<string, unknown>): Promise<MergeContactsResponse> {
  return clientApiJson(
    API_ROUTES.CONTACTS_MERGE,
    mergeContactsResponseSchema,
    {
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    },
    { timeoutMs: BULK_TIMEOUT_MS },
  );
}

export type {
  ContactsDataResult,
  ContactsListParams,
  ContactsSelectableDataResult,
  MapAddressPinsResult,
  MapContactPinsResult,
  MapPinsBounds,
  MapPinsMode,
  SortOrder,
} from "@/lib/api/resources/contacts";

export async function getContactsList(params: ContactsListParams): Promise<ContactsDataResult> {
  const raw = await clientApiJson(buildContactsListPath(params), contactsListResponseSchema);
  return normalizeContactsList(raw, params.limit ?? 50);
}

export async function getContactsSelectableList(
  params: ContactsListParams,
): Promise<ContactsSelectableDataResult> {
  const raw = await clientApiJson(
    buildContactsSelectPath(params),
    contactsSelectableListResponseSchema,
  );
  return normalizeContactsSelectableList(raw, params.limit ?? 50);
}

export async function getContactDetail(
  id: string,
  avatarPreset: AvatarPreset = "large",
): Promise<Contact> {
  const raw = await clientApiJson(buildContactDetailPath(id, avatarPreset), contactResponseSchema);
  return parseContactDetail(raw);
}

export async function getContactRelationships(
  id: string,
  avatarPreset: AvatarPreset = "small",
): Promise<ContactRelationshipWithPeople[]> {
  const raw = await clientApiJson(
    buildContactRelationshipsPath(id, avatarPreset),
    contactRelationshipsResponseSchema,
  );
  return parseContactRelationships(raw);
}

export async function getContactImportantDates(id: string): Promise<ImportantDate[]> {
  const raw = await clientApiJson(
    buildContactImportantDatesPath(id),
    importantDatesListResponseSchema,
  );
  return parseContactImportantDates(raw);
}

export async function getContactLinkedInData(id: string): Promise<LinkedInDataResponse> {
  return clientApiJson(buildContactLinkedInDataPath(id), linkedInDataResponseSchema);
}

export async function getContactTags(id: string): Promise<Tag[]> {
  const raw = await clientApiJson(buildContactTagsPath(id), contactTagListResponseSchema);
  return parseContactTags(raw);
}

export async function getContactInteractions(
  contactId: string,
  params: ContactInteractionsParams = {},
): Promise<Activity[]> {
  const raw = await clientApiJson(
    buildContactInteractionsPath(contactId, params),
    interactionsListResponseSchema,
  );
  return parseContactInteractions(raw, params.limit ?? 50);
}

export async function getMapPins(
  mode: "contact",
  bounds: MapPinsBounds,
): Promise<MapContactPinsResult>;
export async function getMapPins(
  mode: "address",
  bounds: MapPinsBounds,
): Promise<MapAddressPinsResult>;
export async function getMapPins(
  mode: MapPinsMode,
  bounds: MapPinsBounds,
): Promise<MapContactPinsResult | MapAddressPinsResult> {
  return mode === "contact"
    ? parseMapContactPins(
        await clientApiJson(buildMapPinsPath(mode, bounds), mapPinsResponseSchema),
      )
    : parseMapAddressPins(
        await clientApiJson(buildMapPinsPath(mode, bounds), mapAddressPinsResponseSchema),
      );
}

export async function getRelationshipGraph(focus: string | null): Promise<RelationshipGraphResult> {
  const raw = await clientApiJson(
    buildRelationshipGraphPath(focus),
    relationshipGraphResponseSchema,
  );
  return parseRelationshipGraph(raw);
}

export async function getContactGroups(contactId: string): Promise<GroupWithCount[]> {
  const raw = await clientApiJson(buildContactGroupsPath(contactId), contactGroupsResponseSchema);
  return parseContactGroups(raw);
}

export async function createContact(input: CreateContactInput): Promise<Contact> {
  const data = await clientApiJson(API_ROUTES.CONTACTS, createContactResponseSchema, {
    body: JSON.stringify(input),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
  return parseContactDetail(data);
}

export async function updateContact(id: string, patch: UpdateContactInput): Promise<Contact> {
  const data = await clientApiJson(`${API_ROUTES.CONTACTS}/${id}`, createContactResponseSchema, {
    body: JSON.stringify(patch),
    headers: { "Content-Type": "application/json" },
    method: "PATCH",
  });
  return parseContactDetail(data);
}

export async function deleteContact(id: string): Promise<void> {
  await clientApiSend(
    API_ROUTES.CONTACTS,
    {
      body: JSON.stringify({ ids: [id] }),
      headers: { "Content-Type": "application/json" },
      method: "DELETE",
    },
    { timeoutMs: BULK_TIMEOUT_MS },
  );
}

export async function deleteContacts(ids: string[]): Promise<DeleteContactsResponse> {
  return clientApiJson(
    API_ROUTES.CONTACTS,
    deleteContactsResponseSchema,
    {
      body: JSON.stringify({ ids }),
      headers: { "Content-Type": "application/json" },
      method: "DELETE",
    },
    { timeoutMs: BULK_TIMEOUT_MS },
  );
}

export async function deleteContactsFiltered(payload: {
  filter: ContactsFilter;
  excludeIds?: string[];
}): Promise<DeleteContactsResponse> {
  return clientApiJson(
    API_ROUTES.CONTACTS,
    deleteContactsResponseSchema,
    {
      body: JSON.stringify(payload),
      headers: { "Content-Type": "application/json" },
      method: "DELETE",
    },
    { timeoutMs: BULK_TIMEOUT_MS },
  );
}

export async function mergeContacts(body: Record<string, unknown>): Promise<MergeContactsResponse> {
  try {
    return await postMergeContacts(body);
  } catch (error) {
    if (isApiError(error) && error.status >= 500) {
      return await postMergeContacts(body);
    }
    throw error;
  }
}

export async function getMergeAvatarIdentity(
  leftPersonId: string,
  rightPersonId: string,
  init?: RequestInit,
): Promise<MergeAvatarIdentityResponse> {
  const params = new URLSearchParams({ leftPersonId, rightPersonId });
  return clientApiJson(
    `${API_ROUTES.CONTACTS_MERGE_AVATARS}?${params.toString()}`,
    mergeAvatarIdentityResponseSchema,
    init,
  );
}

export async function getContactSharePreview(
  id: string,
  init?: RequestInit,
): Promise<ContactSharePreviewResponse> {
  return clientApiJson(
    `${API_ROUTES.CONTACTS}/${id}/share-preview`,
    contactSharePreviewResponseSchema,
    init,
  );
}

export async function shareContact(body: Record<string, unknown>): Promise<void> {
  await clientApiSend(API_ROUTES.CONTACTS_SHARE, {
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
}

/** One vCard file with the cards of up to `MAX_VCARD_EXPORT_CONTACTS` people. */
export async function downloadContactsVcard(ids: string[]): Promise<Response> {
  const body: ExportContactsVcardRequest = { ids };
  const response = await clientApiFetch(
    `${API_ROUTES.CONTACTS}/vcard`,
    {
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    },
    // The API refuses an Idempotency-Key here: it would store the contact data for the replay.
    { idempotency: false },
  );
  if (!response.ok) {
    await applyTransportResponsePolicy(response);
    throw buildApiErrorFromResponse({
      bodyText: await response.text(),
      status: response.status,
    });
  }
  return response;
}

export async function createContactRelationship(
  contactId: string,
  body: { relationshipType: RelationshipType; relatedPersonId: string },
): Promise<void> {
  await clientApiSend(`${API_ROUTES.CONTACTS}/${contactId}/relationships`, {
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
}

export async function updateContactRelationship(
  contactId: string,
  relationshipId: string,
  body: { relationshipType: RelationshipType; relatedPersonId: string },
): Promise<void> {
  await clientApiSend(`${API_ROUTES.CONTACTS}/${contactId}/relationships/${relationshipId}`, {
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    method: "PATCH",
  });
}

export async function deleteContactRelationship(
  contactId: string,
  relationshipId: string,
): Promise<void> {
  await clientApiSend(`${API_ROUTES.CONTACTS}/${contactId}/relationships/${relationshipId}`, {
    method: "DELETE",
  });
}

export type ImportantDateInput = Pick<
  ImportantDate,
  "id" | "type" | "date" | "note" | "notifyDaysBefore"
>;

export async function putContactImportantDates(
  contactId: string,
  dates: ImportantDateInput[],
): Promise<void> {
  await clientApiSend(`${API_ROUTES.CONTACTS}/${contactId}/important-dates`, {
    body: JSON.stringify({ dates }),
    headers: { "Content-Type": "application/json" },
    method: "PUT",
  });
}

export async function uploadContactPhoto(
  contactId: string,
  file: File,
): Promise<{ avatarUrl: string | null }> {
  const formData = new FormData();
  formData.append("file", file);

  const body = await clientApiJson(
    `${API_ROUTES.CONTACTS}/${contactId}/photo`,
    photoUploadResponseSchema,
    {
      body: formData,
      method: "POST",
    },
    { timeoutMs: UPLOAD_TIMEOUT_MS },
  );
  return { avatarUrl: body.avatarUrl ?? null };
}

export async function deleteContactPhoto(contactId: string): Promise<void> {
  await clientApiSend(`${API_ROUTES.CONTACTS}/${contactId}/photo`, { method: "DELETE" });
}
