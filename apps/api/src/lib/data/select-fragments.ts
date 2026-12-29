/**
 * Column select fragments and shared API query helpers (non-validation).
 */

import type { AvatarTransformOptions } from "@bondery/schemas";
import type { AvatarTransformQuery } from "@bondery/schemas/http";

/** Minimal contact reference — used across channels, addresses, enrichment, social-media */
export type ContactWithId = {
  id: string;
  hasAvatar: boolean;
  avatarUpdatedAt?: string | null;
  updatedAt?: string;
};

/** File received from a multipart upload */
export type UploadFile = {
  fileName: string;
  content: Buffer;
};

/** Contact fields for list/detail queries */
export const CONTACT_SELECT = `
  id,
  userId:user_id,
  firstName:first_name,
  middleName:middle_name,
  lastName:last_name,
  headline,
  location,
  notes,
  notesUpdatedAt:notes_updated_at,
  lastInteraction:last_interaction,
  lastInteractionActivityId:last_interaction_activity_id,
  keepFrequencyDays:keep_frequency_days,
  createdAt:created_at,
  myself,
  language,
  timezone,
  gisPoint:"gisPoint",
  latitude,
  longitude,
  updatedAt:updated_at,
  avatarUpdatedAt:avatar_updated_at,
  hasAvatar:has_avatar
`;

/** Lean identity fields for picker / combobox surfaces. */
export const SELECTABLE_CONTACT_SELECT = `
  id,
  firstName:first_name,
  middleName:middle_name,
  lastName:last_name,
  headline,
  location,
  myself,
  updatedAt:updated_at,
  avatarUpdatedAt:avatar_updated_at,
  hasAvatar:has_avatar
`;

/** Group fields for list/detail queries */
export const GROUP_SELECT = `
  id,
  userId:user_id,
  label,
  description,
  emoji,
  color,
  createdAt:created_at,
  updatedAt:updated_at
`;

/** Tag fields for list/detail queries */
export const TAG_SELECT = `
  id,
  userId:user_id,
  label,
  color,
  createdAt:created_at,
  updatedAt:updated_at
`;

/** Interaction fields for list/detail queries */
export const INTERACTION_SELECT = `
  *,
  participants:interaction_participants(
    person:people(
      id,
      first_name,
      last_name,
      updated_at,
      has_avatar
    )
  )
`;

/** Inner-join variant for filtering interactions by participant contact. */
export const INTERACTION_SELECT_BY_CONTACT = `
  *,
  participants:interaction_participants!inner(
    person_id,
    person:people(
      id,
      first_name,
      last_name,
      updated_at,
      has_avatar
    )
  )
`;

/**
 * Extracts avatar transform options from a parsed query object.
 * Returns `undefined` when neither param is present (no-op for callers).
 */
export function extractAvatarOptions(
  query: Partial<AvatarTransformQuery>,
): AvatarTransformOptions | undefined {
  const { avatarQuality, avatarSize } = query;
  if (!avatarQuality && !avatarSize) {
    return undefined;
  }
  return {
    ...(avatarQuality ? { quality: avatarQuality } : {}),
    ...(avatarSize ? { size: avatarSize } : {}),
  };
}
