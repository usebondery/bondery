"use client";

import { PhotoAvatar } from "@bondery/mantine-next";
import { getAvatarColorFromName } from "@/lib/contacts/avatarColor";

interface ContactAvatarProps {
  avatarUrl: string | null;
  className?: string;
  contactName: string;
  firstName?: string | null;
  lastName?: string | null;
  size?: number | "xs" | "sm" | "md" | "lg" | "xl";
  style?: React.CSSProperties;
}

/**
 * Displays a contact's avatar or initials fallback
 * @param avatarUrl - URL to the contact's avatar image
 * @param contactName - Contact's name for initials fallback
 * @param firstName - First name for deterministic color computation
 * @param lastName - Last name for deterministic color computation
 * @param size - Size of the avatar in pixels (default: 120)
 * @param style - Optional additional styles
 */
export function ContactAvatar({
  avatarUrl,
  contactName,
  firstName,
  lastName,
  size,
  className,
  style,
}: ContactAvatarProps) {
  return (
    <PhotoAvatar
      className={className}
      color={getAvatarColorFromName(firstName, lastName)}
      name={contactName}
      radius="xl"
      size={size}
      src={avatarUrl}
      style={style}
    />
  );
}
