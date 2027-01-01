/**
 * Maps Zod schema instances to OpenAPI examples without attaching `.meta({ example })`
 * on entity schemas (avoids Turbopack init cycles). Used by `getSchemaExample` and
 * `scripts/check-openapi-examples.ts`.
 */
import type { z } from "zod";
import { messageResponseSchema } from "#entities/_shared/index.js";
import {
  createInteractionInputSchema,
  interactionResponseSchema,
  interactionsListResponseSchema,
  updateInteractionInputSchema,
} from "#entities/activity/index.js";
import {
  addressesWithoutPinResponseSchema,
  addressPinProgressSchema,
  setAddressPinRequestSchema,
} from "#entities/address-pin/index.js";
import {
  apiSuccessResponseSchema,
  feedbackFormSchema,
  photoUploadResponseSchema,
  shareContactRequestSchema,
} from "#entities/api/index.js";
import {
  apiKeyCreatedSchema,
  apiKeyListItemSchema,
  apiKeysListResponseSchema,
  createApiKeyInputSchema,
  updateApiKeyLabelInputSchema,
} from "#entities/api-keys/index.js";
import {
  carddavDeviceCredentialsResponseSchema,
  carddavDeviceResponseSchema,
  carddavSettingsResponseSchema,
  createCarddavDeviceInputSchema,
  updateCarddavDeviceInputSchema,
} from "#entities/carddav/index.js";
import {
  chatMessagesListResponseSchema,
  chatRequestSchema,
  chatSessionCreatedResponseSchema,
  chatSessionResponseSchema,
  chatSessionsListResponseSchema,
  updateChatSessionBodySchema,
} from "#entities/chat/index.js";
import {
  bySocialLookupResponseSchema,
  contactRelationshipResponseSchema,
  contactRelationshipsResponseSchema,
  contactResponseSchema,
  contactSharePreviewResponseSchema,
  contactsListResponseSchema,
  contactsSelectableListResponseSchema,
  createContactApiInputSchema,
  createContactBodySchema,
  createContactRelationshipInputSchema,
  createContactResponseSchema,
  deleteContactResponseSchema,
  deleteContactsRequestSchema,
  deleteContactsResponseSchema,
  enrichEligibleCountResponseSchema,
  enrichQueueCountResponseSchema,
  enrichQueueInitBodySchema,
  enrichQueueInitResponseSchema,
  enrichQueueNextBatchResponseSchema,
  enrichQueuePatchBodySchema,
  enrichQueueStatusCountsSchema,
  exportContactsVcardRequestSchema,
  keepInTouchCountResponseSchema,
  linkedInDataResponseSchema,
  linkedInDataUpsertResponseSchema,
  mapAddressPinsResponseSchema,
  mapPinsResponseSchema,
  relationshipGraphResponseSchema,
  updateContactInputSchema,
  updateContactRelationshipInputSchema,
} from "#entities/contact/index.js";
import { exportSummaryResponseSchema, importResultResponseSchema } from "#entities/export/index.js";
import {
  addContactsToGroupRequestSchema,
  addContactsToGroupResponseSchema,
  contactGroupsResponseSchema,
  createGroupSchema,
  groupContactsListResponseSchema,
  groupResponseSchema,
  groupsListResponseSchema,
  removeGroupMembersRequestSchema,
  removeGroupMembersResponseSchema,
  updateGroupSchema,
} from "#entities/group/index.js";
import {
  enrichContactRequestSchema,
  instagramImportCommitRequestSchema,
  instagramImportCommitResponseSchema,
  instagramParseResponseSchema,
  linkedInDataRequestSchema,
  linkedInImportCommitRequestSchema,
  linkedInImportCommitResponseSchema,
  linkedInParseResponseSchema,
  redirectRequestSchema,
  redirectResponseSchema,
  thunderbirdImportCommitRequestSchema,
  thunderbirdParseResponseSchema,
  vcardImportCommitRequestSchema,
  vcardImportCommitResponseSchema,
  vcardParseResponseSchema,
} from "#entities/import/index.js";
import { importantDatesListResponseSchema } from "#entities/important-date/index.js";
import {
  mcpConsentListItemSchema,
  mcpConsentsListResponseSchema,
} from "#entities/mcp-consents/index.js";
import {
  declineMergeRecommendationResponseSchema,
  mergeAvatarIdentityResponseSchema,
  mergeContactsRequestSchema,
  mergeContactsResponseSchema,
  mergeRecommendationsCountResponseSchema,
  mergeRecommendationsResponseSchema,
  refreshMergeRecommendationsResponseSchema,
} from "#entities/merge/index.js";
import {
  reminderDigestRequestSchema,
  reminderDigestResponseSchema,
  upcomingRemindersResponseSchema,
} from "#entities/reminder/index.js";
import { userSessionResponseSchema } from "#entities/session/index.js";
import {
  updateAccountInputSchema,
  updateImportFollowupBodySchema,
  updateSettingsBodySchema,
  userAccountResponseSchema,
  userSettingsResponseSchema,
} from "#entities/settings/index.js";
import { stepUpTokenResponseSchema } from "#entities/step-up/index.js";
import {
  checkoutResponseSchema,
  subscriptionStatusResponseSchema,
} from "#entities/subscription/index.js";
import {
  addContactsToTagResponseSchema,
  contactTagBodySchema,
  contactTagListResponseSchema,
  createTagInputSchema,
  removeContactsFromTagResponseSchema,
  tagMembershipRequestSchema,
  tagMembersListResponseSchema,
  tagResponseSchema,
  tagsListResponseSchema,
  tagUpdateResponseSchema,
  updateTagSchema,
} from "#entities/tag/index.js";
import { apiErrorResponseSchema } from "#errors/api-error-response/index.js";
import { geocodeSuggestResponseSchema, geocodeTimezoneResponseSchema } from "#geocode/schema.js";
import {
  geocodeSuggestResponseWireSchema,
  geocodeTimezoneResponseWireSchema,
  idsRequestBodySchema,
  importantDatesReplaceBodySchema,
  mergeAvatarIdentityQuerySchema,
} from "#http/index.js";
import { OPENAPI_SCHEMA_EXAMPLES } from "#openapi/example-fixtures.js";
import { syncConflictErrorResponseSchema } from "#sync/conflict/index.js";
import { syncBootstrapResponseSchema, syncPullResponseSchema } from "#sync/pull/index.js";
import { syncPushRequestSchema, syncPushResponseSchema } from "#sync/push/index.js";
import { syncWsTicketResponseSchema } from "#sync/ws/schema.js";

type OpenApiSchemaExampleEntry = {
  name: string;
  schema: z.ZodType;
};

const RESPONSE_SCHEMA_EXAMPLES: OpenApiSchemaExampleEntry[] = [
  { name: "messageResponseSchema", schema: messageResponseSchema },
  { name: "apiSuccessResponseSchema", schema: apiSuccessResponseSchema },
  { name: "apiErrorResponseSchema", schema: apiErrorResponseSchema },
  { name: "syncConflictErrorResponseSchema", schema: syncConflictErrorResponseSchema },
  { name: "photoUploadResponseSchema", schema: photoUploadResponseSchema },
  { name: "contactResponseSchema", schema: contactResponseSchema },
  { name: "contactSharePreviewResponseSchema", schema: contactSharePreviewResponseSchema },
  { name: "createContactResponseSchema", schema: createContactResponseSchema },
  { name: "contactsListResponseSchema", schema: contactsListResponseSchema },
  { name: "contactsSelectableListResponseSchema", schema: contactsSelectableListResponseSchema },
  { name: "mapPinsResponseSchema", schema: mapPinsResponseSchema },
  { name: "mapAddressPinsResponseSchema", schema: mapAddressPinsResponseSchema },
  { name: "relationshipGraphResponseSchema", schema: relationshipGraphResponseSchema },
  { name: "contactRelationshipsResponseSchema", schema: contactRelationshipsResponseSchema },
  { name: "contactRelationshipResponseSchema", schema: contactRelationshipResponseSchema },
  { name: "deleteContactsResponseSchema", schema: deleteContactsResponseSchema },
  { name: "deleteContactResponseSchema", schema: deleteContactResponseSchema },
  { name: "bySocialLookupResponseSchema", schema: bySocialLookupResponseSchema },
  {
    name: "carddavDeviceCredentialsResponseSchema",
    schema: carddavDeviceCredentialsResponseSchema,
  },
  { name: "carddavDeviceResponseSchema", schema: carddavDeviceResponseSchema },
  { name: "carddavSettingsResponseSchema", schema: carddavSettingsResponseSchema },
  { name: "linkedInDataResponseSchema", schema: linkedInDataResponseSchema },
  { name: "enrichEligibleCountResponseSchema", schema: enrichEligibleCountResponseSchema },
  { name: "enrichQueueCountResponseSchema", schema: enrichQueueCountResponseSchema },
  { name: "keepInTouchCountResponseSchema", schema: keepInTouchCountResponseSchema },
  { name: "exportSummaryResponseSchema", schema: exportSummaryResponseSchema },
  { name: "importResultResponseSchema", schema: importResultResponseSchema },
  { name: "enrichQueueStatusCountsSchema", schema: enrichQueueStatusCountsSchema },
  { name: "enrichQueueInitResponseSchema", schema: enrichQueueInitResponseSchema },
  { name: "enrichQueueNextBatchResponseSchema", schema: enrichQueueNextBatchResponseSchema },
  { name: "linkedInDataUpsertResponseSchema", schema: linkedInDataUpsertResponseSchema },
  { name: "addressPinProgressSchema", schema: addressPinProgressSchema },
  { name: "addressesWithoutPinResponseSchema", schema: addressesWithoutPinResponseSchema },
  { name: "mergeContactsResponseSchema", schema: mergeContactsResponseSchema },
  { name: "mergeAvatarIdentityResponseSchema", schema: mergeAvatarIdentityResponseSchema },
  { name: "mergeRecommendationsResponseSchema", schema: mergeRecommendationsResponseSchema },
  {
    name: "mergeRecommendationsCountResponseSchema",
    schema: mergeRecommendationsCountResponseSchema,
  },
  {
    name: "declineMergeRecommendationResponseSchema",
    schema: declineMergeRecommendationResponseSchema,
  },
  {
    name: "refreshMergeRecommendationsResponseSchema",
    schema: refreshMergeRecommendationsResponseSchema,
  },
  { name: "groupsListResponseSchema", schema: groupsListResponseSchema },
  { name: "groupResponseSchema", schema: groupResponseSchema },
  { name: "groupContactsListResponseSchema", schema: groupContactsListResponseSchema },
  { name: "addContactsToGroupResponseSchema", schema: addContactsToGroupResponseSchema },
  { name: "removeGroupMembersResponseSchema", schema: removeGroupMembersResponseSchema },
  { name: "contactGroupsResponseSchema", schema: contactGroupsResponseSchema },
  { name: "tagsListResponseSchema", schema: tagsListResponseSchema },
  { name: "tagResponseSchema", schema: tagResponseSchema },
  { name: "tagUpdateResponseSchema", schema: tagUpdateResponseSchema },
  { name: "addContactsToTagResponseSchema", schema: addContactsToTagResponseSchema },
  { name: "removeContactsFromTagResponseSchema", schema: removeContactsFromTagResponseSchema },
  { name: "tagMembersListResponseSchema", schema: tagMembersListResponseSchema },
  { name: "checkoutResponseSchema", schema: checkoutResponseSchema },
  { name: "subscriptionStatusResponseSchema", schema: subscriptionStatusResponseSchema },
  { name: "contactTagListResponseSchema", schema: contactTagListResponseSchema },
  { name: "interactionsListResponseSchema", schema: interactionsListResponseSchema },
  { name: "interactionResponseSchema", schema: interactionResponseSchema },
  { name: "importantDatesListResponseSchema", schema: importantDatesListResponseSchema },
  { name: "upcomingRemindersResponseSchema", schema: upcomingRemindersResponseSchema },
  { name: "reminderDigestResponseSchema", schema: reminderDigestResponseSchema },
  { name: "redirectResponseSchema", schema: redirectResponseSchema },
  { name: "linkedInParseResponseSchema", schema: linkedInParseResponseSchema },
  { name: "linkedInImportCommitResponseSchema", schema: linkedInImportCommitResponseSchema },
  { name: "instagramParseResponseSchema", schema: instagramParseResponseSchema },
  { name: "instagramImportCommitResponseSchema", schema: instagramImportCommitResponseSchema },
  { name: "thunderbirdParseResponseSchema", schema: thunderbirdParseResponseSchema },
  { name: "vcardParseResponseSchema", schema: vcardParseResponseSchema },
  { name: "vcardImportCommitResponseSchema", schema: vcardImportCommitResponseSchema },
  { name: "syncPullResponseSchema", schema: syncPullResponseSchema },
  { name: "syncBootstrapResponseSchema", schema: syncBootstrapResponseSchema },
  { name: "syncPushResponseSchema", schema: syncPushResponseSchema },
  { name: "syncWsTicketResponseSchema", schema: syncWsTicketResponseSchema },
  { name: "userSessionResponseSchema", schema: userSessionResponseSchema },
  { name: "userSettingsResponseSchema", schema: userSettingsResponseSchema },
  { name: "userAccountResponseSchema", schema: userAccountResponseSchema },
  { name: "apiKeysListResponseSchema", schema: apiKeysListResponseSchema },
  { name: "mcpConsentListItemSchema", schema: mcpConsentListItemSchema },
  { name: "mcpConsentsListResponseSchema", schema: mcpConsentsListResponseSchema },
  { name: "stepUpTokenResponseSchema", schema: stepUpTokenResponseSchema },
  { name: "apiKeyListItemSchema", schema: apiKeyListItemSchema },
  { name: "apiKeyCreatedSchema", schema: apiKeyCreatedSchema },
  { name: "chatSessionsListResponseSchema", schema: chatSessionsListResponseSchema },
  { name: "chatMessagesListResponseSchema", schema: chatMessagesListResponseSchema },
  { name: "chatSessionCreatedResponseSchema", schema: chatSessionCreatedResponseSchema },
  { name: "chatSessionResponseSchema", schema: chatSessionResponseSchema },
  { name: "geocodeSuggestResponseSchema", schema: geocodeSuggestResponseSchema },
  { name: "geocodeTimezoneResponseSchema", schema: geocodeTimezoneResponseSchema },
  { name: "geocodeSuggestResponseWireSchema", schema: geocodeSuggestResponseWireSchema },
  { name: "geocodeTimezoneResponseWireSchema", schema: geocodeTimezoneResponseWireSchema },
];

const REQUEST_SCHEMA_EXAMPLES: OpenApiSchemaExampleEntry[] = [
  { name: "createContactApiInputSchema", schema: createContactApiInputSchema },
  { name: "createContactBodySchema", schema: createContactBodySchema },
  { name: "setAddressPinRequestSchema", schema: setAddressPinRequestSchema },
  { name: "updateContactInputSchema", schema: updateContactInputSchema },
  { name: "deleteContactsRequestSchema", schema: deleteContactsRequestSchema },
  { name: "exportContactsVcardRequestSchema", schema: exportContactsVcardRequestSchema },
  { name: "createContactRelationshipInputSchema", schema: createContactRelationshipInputSchema },
  { name: "updateContactRelationshipInputSchema", schema: updateContactRelationshipInputSchema },
  { name: "enrichQueueInitBodySchema", schema: enrichQueueInitBodySchema },
  { name: "enrichQueuePatchBodySchema", schema: enrichQueuePatchBodySchema },
  { name: "createGroupSchema", schema: createGroupSchema },
  { name: "updateGroupSchema", schema: updateGroupSchema },
  { name: "addContactsToGroupRequestSchema", schema: addContactsToGroupRequestSchema },
  { name: "removeGroupMembersRequestSchema", schema: removeGroupMembersRequestSchema },
  { name: "createTagInputSchema", schema: createTagInputSchema },
  { name: "updateTagSchema", schema: updateTagSchema },
  { name: "tagMembershipRequestSchema", schema: tagMembershipRequestSchema },
  { name: "contactTagBodySchema", schema: contactTagBodySchema },
  { name: "idsRequestBodySchema", schema: idsRequestBodySchema },
  { name: "mergeAvatarIdentityQuerySchema", schema: mergeAvatarIdentityQuerySchema },
  { name: "createInteractionInputSchema", schema: createInteractionInputSchema },
  { name: "updateInteractionInputSchema", schema: updateInteractionInputSchema },
  { name: "importantDatesReplaceBodySchema", schema: importantDatesReplaceBodySchema },
  { name: "mergeContactsRequestSchema", schema: mergeContactsRequestSchema },
  { name: "enrichContactRequestSchema", schema: enrichContactRequestSchema },
  { name: "linkedInDataRequestSchema", schema: linkedInDataRequestSchema },
  { name: "linkedInImportCommitRequestSchema", schema: linkedInImportCommitRequestSchema },
  { name: "instagramImportCommitRequestSchema", schema: instagramImportCommitRequestSchema },
  { name: "vcardImportCommitRequestSchema", schema: vcardImportCommitRequestSchema },
  { name: "thunderbirdImportCommitRequestSchema", schema: thunderbirdImportCommitRequestSchema },
  { name: "redirectRequestSchema", schema: redirectRequestSchema },
  { name: "shareContactRequestSchema", schema: shareContactRequestSchema },
  { name: "feedbackFormSchema", schema: feedbackFormSchema },
  { name: "createApiKeyInputSchema", schema: createApiKeyInputSchema },
  { name: "createCarddavDeviceInputSchema", schema: createCarddavDeviceInputSchema },
  { name: "updateApiKeyLabelInputSchema", schema: updateApiKeyLabelInputSchema },
  { name: "updateAccountInputSchema", schema: updateAccountInputSchema },
  { name: "updateImportFollowupBodySchema", schema: updateImportFollowupBodySchema },
  { name: "updateSettingsBodySchema", schema: updateSettingsBodySchema },
  { name: "updateChatSessionBodySchema", schema: updateChatSessionBodySchema },
  { name: "updateCarddavDeviceInputSchema", schema: updateCarddavDeviceInputSchema },
  { name: "chatRequestSchema", schema: chatRequestSchema },
  { name: "syncPushRequestSchema", schema: syncPushRequestSchema },
  { name: "reminderDigestRequestSchema", schema: reminderDigestRequestSchema },
];

const schemaExampleByIdentity = new WeakMap<z.ZodType, unknown>();

for (const { name, schema } of [...RESPONSE_SCHEMA_EXAMPLES, ...REQUEST_SCHEMA_EXAMPLES]) {
  const example = OPENAPI_SCHEMA_EXAMPLES[name];
  if (example !== undefined) {
    schemaExampleByIdentity.set(schema, example);
  }
}

export type { OpenApiSchemaExampleEntry };
export { REQUEST_SCHEMA_EXAMPLES, RESPONSE_SCHEMA_EXAMPLES };

export function getRegisteredSchemaExample(schema: z.ZodType): unknown {
  return schemaExampleByIdentity.get(schema);
}

export function getNamedSchemaExample(name: string, schema: z.ZodType): unknown {
  if (name in OPENAPI_SCHEMA_EXAMPLES) {
    return OPENAPI_SCHEMA_EXAMPLES[name];
  }

  const meta = schema.meta();
  if (meta && typeof meta === "object" && "example" in meta) {
    return meta.example;
  }
  return undefined;
}
