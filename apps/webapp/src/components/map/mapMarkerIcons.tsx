import { BRAND_PRIMARY_COLOR, BRAND_PRIMARY_SHADES } from "@bondery/branding";
import { Avatar } from "@mantine/core";
import type { HTMLAttributes, Ref } from "react";
import { getAvatarColorFromName } from "@/lib/contacts/avatarColor";
import { nonEmpty } from "@/lib/shared/nonEmpty";

const PERSON_MARKER_SIZE = 34;
const EMOJI_FONT_SIZE = 16;
const SELF_MARKER_SIZE = 34;
const PLACE_ANCHOR_SIZE = 12;

type ClusterTier = {
  diameter: number;
  /** Solid Mantine branding-primary shade (not a CSS gradient). */
  shade: (typeof BRAND_PRIMARY_SHADES)[number];
};

export const avatarRingStyle = {
  backgroundColor: "#fff",
  border: `3px solid ${BRAND_PRIMARY_COLOR}`,
  boxShadow: "0 0 0 2px #fff, 0 1px 4px rgba(0, 0, 0, 0.25)",
  opacity: 1,
} as const;

export function getClusterTier(count: number): ClusterTier {
  if (count >= 50) {
    return { diameter: 64, shade: BRAND_PRIMARY_SHADES[8] };
  }
  if (count >= 25) {
    return { diameter: 56, shade: BRAND_PRIMARY_SHADES[7] };
  }
  if (count >= 10) {
    return { diameter: 48, shade: BRAND_PRIMARY_SHADES[6] };
  }
  if (count >= 5) {
    return { diameter: 40, shade: BRAND_PRIMARY_SHADES[5] };
  }
  return { diameter: 32, shade: BRAND_PRIMARY_SHADES[4] };
}

export function PersonMapAvatarMarker({
  avatarUrl,
  firstName,
  lastName,
  name,
  ref,
  style,
  ...rest
}: {
  avatarUrl?: string | null;
  firstName: string;
  lastName?: string | null;
  name: string;
  ref?: Ref<HTMLDivElement>;
} & HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...rest}
      aria-label={name}
      data-person-map-marker=""
      ref={ref}
      role="img"
      style={{ cursor: "inherit", opacity: 1, pointerEvents: "auto", ...style }}
    >
      <Avatar
        color={getAvatarColorFromName(firstName, lastName)}
        name={name}
        radius="xl"
        size={PERSON_MARKER_SIZE}
        src={nonEmpty(avatarUrl)}
        style={avatarRingStyle}
      />
    </div>
  );
}

/** Same ring as a person, with an emoji. White in both themes, because the map tiles are light. */
export function EmojiMapMarker({
  emoji,
  ref,
  style,
  ...rest
}: { emoji: string; ref?: Ref<HTMLDivElement> } & HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...rest}
      data-place-map-marker=""
      ref={ref}
      role="img"
      style={{
        ...avatarRingStyle,
        alignItems: "center",
        borderRadius: "50%",
        cursor: "inherit",
        display: "flex",
        fontSize: EMOJI_FONT_SIZE,
        height: PERSON_MARKER_SIZE,
        justifyContent: "center",
        lineHeight: 1,
        pointerEvents: "auto",
        width: PERSON_MARKER_SIZE,
        ...style,
      }}
    >
      {emoji}
    </div>
  );
}

export function SelfMapAvatarMarker(input: {
  ariaLabel: string;
  avatarUrl: string | null;
  displayName: string;
}) {
  return (
    <div
      aria-label={input.ariaLabel}
      data-person-map-self-marker=""
      role="img"
      style={{ opacity: 1, pointerEvents: "none" }}
      title={input.ariaLabel}
    >
      <Avatar
        name={input.displayName}
        radius="xl"
        size={SELF_MARKER_SIZE}
        src={nonEmpty(input.avatarUrl)}
        style={{ ...avatarRingStyle, pointerEvents: "none" }}
      />
    </div>
  );
}

export function PlaceAnchorMarker() {
  return (
    <div
      aria-hidden
      data-person-map-place-anchor=""
      style={{
        ...avatarRingStyle,
        backgroundColor: BRAND_PRIMARY_COLOR,
        borderRadius: "50%",
        height: PLACE_ANCHOR_SIZE,
        pointerEvents: "none",
        width: PLACE_ANCHOR_SIZE,
      }}
    />
  );
}

export function ClusterMapBubble({ ariaLabel, count }: { ariaLabel: string; count: number }) {
  const { diameter, shade } = getClusterTier(count);
  const fontSize = Math.max(11, Math.round(diameter * 0.34));

  return (
    <div
      aria-label={ariaLabel}
      data-person-map-cluster=""
      role="img"
      style={{
        alignItems: "center",
        background: shade,
        border: "2.5px solid #fff",
        borderRadius: "50%",
        boxShadow: "0 1px 4px rgba(0, 0, 0, 0.28)",
        color: "#fff",
        display: "flex",
        fontFamily: "system-ui, -apple-system, sans-serif",
        fontSize,
        fontWeight: 600,
        height: diameter,
        justifyContent: "center",
        lineHeight: 1,
        width: diameter,
      }}
    >
      {count}
    </div>
  );
}
