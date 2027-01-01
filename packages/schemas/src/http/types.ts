import type { ContactAddressFields } from "#entities/address/types.js";
import type { ContactSortOrder } from "#entities/contact/types.js";
import type { ReplaceImportantDatesInput } from "#entities/important-date/types.js";

export interface UuidParam {
  id: string;
}

export interface PaginationQuery {
  limit: number;
  offset: number;
}

export interface SearchQuery {
  search?: string;
}

export interface AvatarTransformQuery {
  avatarQuality?: "low" | "medium" | "high";
  avatarSize?: "small" | "medium" | "large";
}

export interface PeopleListQuery extends PaginationQuery {
  avatarQuality?: "low" | "medium" | "high";
  avatarSize?: "small" | "medium" | "large";
  keepInTouch?: boolean;
  search?: string;
  sort?: ContactSortOrder;
  /** Contact matches any listed tag id (OR). */
  tag_ids?: string[];
}

export interface GeocodeSuggestQuery {
  mode: "address" | "place";
  search: string;
}

export interface GeocodeTimezoneQuery {
  lat: number;
  lon: number;
}

export interface PreviewListQuery {
  avatarQuality?: "low" | "medium" | "high";
  avatarSize?: "small" | "medium" | "large";
  previewLimit?: string;
}

export interface InteractionsListQuery extends PaginationQuery {
  avatarQuality?: "low" | "medium" | "high";
  avatarSize?: "small" | "medium" | "large";
  contactId?: string;
  /** Inclusive ISO datetime upper bound on `interaction.date`. */
  end_date?: string;
  /** Trimmed text. Empty means no text filter. */
  search?: string;
  /** Inclusive ISO datetime lower bound on `interaction.date`. */
  start_date?: string;
}

export interface ChatMessagesQuery extends PaginationQuery {
  sort?: "createdAtAsc";
}

export interface ChatSessionIdParam {
  sessionId: string;
}

export interface AddressesWithoutPinQuery extends PaginationQuery {
  avatarQuality?: AvatarTransformQuery["avatarQuality"];
  avatarSize?: AvatarTransformQuery["avatarSize"];
  kept: "false" | "true";
}

export interface MergeRecommendationsQuery extends PaginationQuery {
  avatarQuality?: "low" | "medium" | "high";
  avatarSize?: "small" | "medium" | "large";
  declined?: string;
}

export interface MergeAvatarIdentityQuery {
  leftPersonId: string;
  rightPersonId: string;
}

export interface SyncPullQuery {
  limit?: number;
  since: number;
  waitMs?: number;
}

export interface ContactRelationshipIdParam {
  id: string;
  relationshipId: string;
}

export interface ImportantDatesReplaceBody {
  dates: ReplaceImportantDatesInput;
}

export interface GeocodeSuggestResponseWire {
  addresses: ContactAddressFields[];
}

export interface GeocodeTimezoneResponseWire {
  timezone: string | null;
}
