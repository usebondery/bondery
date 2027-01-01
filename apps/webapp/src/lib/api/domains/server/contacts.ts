import "server-only";

import { API_ROUTES } from "@bondery/helpers/globals/paths";
import type {
  Activity,
  Contact,
  ContactRelationshipWithPeople,
  ContactSharePreviewResponse,
  GroupWithCount,
  ImportantDate,
  LinkedInDataResponse,
  Tag,
} from "@bondery/schemas";
import {
  contactGroupsResponseSchema,
  contactRelationshipsResponseSchema,
  contactResponseSchema,
  contactSharePreviewResponseSchema,
  contactsListResponseSchema,
  contactsSelectableListResponseSchema,
  contactTagListResponseSchema,
  importantDatesListResponseSchema,
  interactionsListResponseSchema,
  linkedInDataResponseSchema,
  mapAddressPinsResponseSchema,
  mapPinsResponseSchema,
} from "@bondery/schemas";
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
} from "@/lib/api/resources/contacts";
import { type ServerApiFetchOptions, serverApiJson } from "@/lib/api/server";
import type { AvatarPreset } from "@/lib/contacts/avatarParams";

type ContactReadOptions = Pick<ServerApiFetchOptions, "cache" | "next" | "transportPolicy">;

const CONTACTS_TAG = { next: { tags: ["contacts"] } } satisfies ServerApiFetchOptions;

export async function getContactsListServer(
  params: ContactsListParams,
  options: ContactReadOptions = {},
): Promise<ContactsDataResult> {
  const raw = await serverApiJson(
    buildContactsListPath(params),
    contactsListResponseSchema,
    undefined,
    {
      ...CONTACTS_TAG,
      ...options,
    },
  );
  return normalizeContactsList(raw, params.limit ?? 50);
}

export async function getContactsSelectableListServer(
  params: ContactsListParams,
  options: ContactReadOptions = {},
): Promise<ContactsSelectableDataResult> {
  const raw = await serverApiJson(
    buildContactsSelectPath(params),
    contactsSelectableListResponseSchema,
    undefined,
    {
      ...CONTACTS_TAG,
      ...options,
    },
  );
  return normalizeContactsSelectableList(raw, params.limit ?? 50);
}

export async function getContactDetailServer(
  id: string,
  avatarPreset: AvatarPreset = "large",
  options: ContactReadOptions = {},
): Promise<Contact> {
  const raw = await serverApiJson(
    buildContactDetailPath(id, avatarPreset),
    contactResponseSchema,
    undefined,
    { ...CONTACTS_TAG, ...options },
  );
  return parseContactDetail(raw);
}

export async function getContactRelationshipsServer(
  id: string,
  avatarPreset: AvatarPreset = "small",
  options: ContactReadOptions = {},
): Promise<ContactRelationshipWithPeople[]> {
  const raw = await serverApiJson(
    buildContactRelationshipsPath(id, avatarPreset),
    contactRelationshipsResponseSchema,
    undefined,
    { next: { tags: ["relationships", "contacts"] }, ...options },
  );
  return parseContactRelationships(raw);
}

export async function getContactImportantDatesServer(
  id: string,
  options: ContactReadOptions = {},
): Promise<ImportantDate[]> {
  const raw = await serverApiJson(
    buildContactImportantDatesPath(id),
    importantDatesListResponseSchema,
    undefined,
    { next: { tags: ["important-dates", "contacts"] }, ...options },
  );
  return parseContactImportantDates(raw);
}

export async function getContactLinkedInDataServer(
  id: string,
  options: ContactReadOptions = {},
): Promise<LinkedInDataResponse> {
  return serverApiJson(buildContactLinkedInDataPath(id), linkedInDataResponseSchema, undefined, {
    ...CONTACTS_TAG,
    ...options,
  });
}

export async function getContactTagsServer(
  id: string,
  options: ContactReadOptions = {},
): Promise<Tag[]> {
  const raw = await serverApiJson(
    buildContactTagsPath(id),
    contactTagListResponseSchema,
    undefined,
    {
      next: { tags: ["tags", "contacts"] },
      ...options,
    },
  );
  return parseContactTags(raw);
}

export async function getContactInteractionsServer(
  contactId: string,
  params: ContactInteractionsParams = {},
  options: ContactReadOptions = {},
): Promise<Activity[]> {
  const raw = await serverApiJson(
    buildContactInteractionsPath(contactId, params),
    interactionsListResponseSchema,
    undefined,
    { next: { tags: ["interactions", "contacts"] }, ...options },
  );
  return parseContactInteractions(raw, params.limit ?? 50);
}

export async function getMapPinsServer(
  mode: "contact",
  bounds: MapPinsBounds,
  options?: ContactReadOptions,
): Promise<MapContactPinsResult>;
export async function getMapPinsServer(
  mode: "address",
  bounds: MapPinsBounds,
  options?: ContactReadOptions,
): Promise<MapAddressPinsResult>;
export async function getMapPinsServer(
  mode: MapPinsMode,
  bounds: MapPinsBounds,
  options: ContactReadOptions = {},
): Promise<MapContactPinsResult | MapAddressPinsResult> {
  const path = buildMapPinsPath(mode, bounds);
  const serverOptions = { ...CONTACTS_TAG, ...options };
  return mode === "contact"
    ? parseMapContactPins(
        await serverApiJson(path, mapPinsResponseSchema, undefined, serverOptions),
      )
    : parseMapAddressPins(
        await serverApiJson(path, mapAddressPinsResponseSchema, undefined, serverOptions),
      );
}

export async function getContactGroupsServer(
  contactId: string,
  options: ContactReadOptions = {},
): Promise<GroupWithCount[]> {
  const raw = await serverApiJson(
    buildContactGroupsPath(contactId),
    contactGroupsResponseSchema,
    undefined,
    { next: { tags: ["groups", "contacts"] }, ...options },
  );
  return parseContactGroups(raw);
}

export async function getContactSharePreviewServer(
  id: string,
  options: ContactReadOptions = {},
): Promise<ContactSharePreviewResponse> {
  return serverApiJson(
    `${API_ROUTES.CONTACTS}/${id}/share-preview`,
    contactSharePreviewResponseSchema,
    undefined,
    { ...CONTACTS_TAG, ...options },
  );
}
