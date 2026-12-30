"use client";

import { PersonAvatarTooltip } from "@bondery/mantine-next";
import { Text, Tooltip } from "@mantine/core";
import { firstNonEmpty } from "@/lib/shared/nonEmpty";
import { EmojiMapMarker, PersonMapAvatarMarker } from "./mapMarkerIcons";
import type { PeopleMapMarker } from "./PeopleMap";

const WHITESPACE = /\s+/u;

/** What a pin shows: the emoji and address of a place, or the photo and card of a person. */
export function MapPin({ marker }: { marker: PeopleMapMarker }) {
  if (marker.place) {
    const { address, emoji, label } = marker.place;
    return (
      <Tooltip
        events={{ focus: true, hover: true, touch: true }}
        label={
          <>
            <Text fw={600} inherit>
              {label}
            </Text>
            {address}
          </>
        }
      >
        <EmojiMapMarker aria-label={marker.name} emoji={emoji} />
      </Tooltip>
    );
  }

  const nameParts = marker.name.trim().split(WHITESPACE).filter(Boolean);
  const firstName = firstNonEmpty(marker.firstName, nameParts[0]) ?? marker.name;
  const lastName = marker.lastName ?? (nameParts.length > 1 ? nameParts.slice(1).join(" ") : null);

  return (
    <PersonAvatarTooltip
      person={{
        avatar: marker.avatarUrl ?? null,
        firstName,
        headline: marker.headline ?? null,
        id: marker.personId ?? marker.id,
        lastName,
        location: marker.location ?? null,
      }}
    >
      <PersonMapAvatarMarker
        avatarUrl={marker.avatarUrl}
        firstName={firstName}
        lastName={lastName}
        name={marker.name}
      />
    </PersonAvatarTooltip>
  );
}
