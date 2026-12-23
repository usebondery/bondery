"use client";

import { BRAND_PRIMARY_COLOR } from "@bondery/branding";
import { PersonAvatarTooltip } from "@bondery/mantine-next";
import { Marker, type MarkerEvent } from "@vis.gl/react-maplibre";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { routeAssert } from "@/lib/navigation/route/assert";
import { firstNonEmpty } from "@/lib/shared/nonEmpty";
import { PersonMapAvatarMarker, PlaceAnchorMarker } from "./mapMarkerIcons";
import { layoutSpiderfy, type SpiderfyOffset } from "./mapSpiderfy";
import type { PeopleMapMarker } from "./PeopleMap";

const PATTERN = /\s+/u;
const PLACE_ANCHOR_SIZE = 12;

function spiderfyExpandStyle(isExpanded: boolean, offset: SpiderfyOffset) {
  return {
    transform: isExpanded
      ? "translate(0px, 0px)"
      : `translate(${-offset.offsetX}px, ${-offset.offsetY}px)`,
    transition: "var(--control-transition)",
  } as const;
}

function maxOffsetExtent(offsets: readonly SpiderfyOffset[]): number {
  let max = 0;
  for (const offset of offsets) {
    const extent = Math.hypot(offset.offsetX, offset.offsetY);
    if (extent > max) {
      max = extent;
    }
  }
  return max;
}

function PersonSpiderfyPin({
  disableChipNavigation,
  isExpanded,
  latitude,
  longitude,
  marker,
  offset,
}: {
  disableChipNavigation: boolean;
  isExpanded: boolean;
  latitude: number;
  longitude: number;
  marker: PeopleMapMarker;
  offset: SpiderfyOffset;
}) {
  const router = useRouter();
  const nameParts = marker.name.trim().split(PATTERN).filter(Boolean);
  const firstName = firstNonEmpty(marker.firstName, nameParts[0]) ?? marker.name;
  const lastName = marker.lastName ?? (nameParts.length > 1 ? nameParts.slice(1).join(" ") : null);
  const canNavigate = Boolean(marker.href) && !disableChipNavigation;

  return (
    <Marker
      anchor="center"
      latitude={latitude}
      longitude={longitude}
      offset={[offset.offsetX, offset.offsetY]}
      onClick={
        canNavigate
          ? (event: MarkerEvent<MouseEvent>) => {
              event.originalEvent.stopPropagation();
              router.push(routeAssert(marker.href as string));
            }
          : undefined
      }
      style={{ cursor: canNavigate ? "pointer" : "default" }}
    >
      <div style={spiderfyExpandStyle(isExpanded, offset)}>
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
      </div>
    </Marker>
  );
}

function usePaintExpand(): boolean {
  const [isExpanded, setIsExpanded] = useState(false);

  useEffect(() => {
    let frameTwo = 0;
    const frameOne = requestAnimationFrame(() => {
      frameTwo = requestAnimationFrame(() => {
        setIsExpanded(true);
      });
    });
    return () => {
      cancelAnimationFrame(frameOne);
      cancelAnimationFrame(frameTwo);
    };
  }, []);

  return isExpanded;
}

function SpiderfyLegLines({
  isExpanded,
  markers,
  offsets,
}: {
  isExpanded: boolean;
  markers: PeopleMapMarker[];
  offsets: SpiderfyOffset[];
}) {
  const legExtent = maxOffsetExtent(offsets);
  if (legExtent <= 0) {
    return null;
  }
  const svgSize = Math.max(legExtent * 2, 1);
  const center = svgSize / 2;

  return (
    <svg
      aria-hidden
      height={svgSize}
      style={{
        left: "50%",
        overflow: "visible",
        pointerEvents: "none",
        position: "absolute",
        top: "50%",
        transform: isExpanded ? "translate(-50%, -50%) scale(1)" : "translate(-50%, -50%) scale(0)",
        transformOrigin: "center center",
        transition: "var(--control-transition)",
      }}
      width={svgSize}
    >
      {offsets.map((offset, index) => {
        const marker = markers[index];
        if (marker === undefined) {
          return null;
        }
        return (
          <line
            key={marker.id}
            stroke={BRAND_PRIMARY_COLOR}
            strokeLinecap="round"
            strokeWidth={1.5}
            x1={center}
            x2={center + offset.offsetX}
            y1={center}
            y2={center + offset.offsetY}
          />
        );
      })}
    </svg>
  );
}

function SpiderfyAnchorMarker({
  isExpanded,
  latitude,
  longitude,
  markers,
  offsets,
}: {
  isExpanded: boolean;
  latitude: number;
  longitude: number;
  markers: PeopleMapMarker[];
  offsets: SpiderfyOffset[];
}) {
  return (
    <Marker
      anchor="center"
      latitude={latitude}
      longitude={longitude}
      style={{ cursor: "default", pointerEvents: "none" }}
    >
      <div
        data-person-map-spiderfy=""
        style={{
          height: PLACE_ANCHOR_SIZE,
          pointerEvents: "none",
          position: "relative",
          width: PLACE_ANCHOR_SIZE,
        }}
      >
        <SpiderfyLegLines isExpanded={isExpanded} markers={markers} offsets={offsets} />
        <PlaceAnchorMarker />
      </div>
    </Marker>
  );
}

export function SpiderfiedPlaceMarkers({
  disableChipNavigation,
  latitude,
  longitude,
  markers,
}: {
  disableChipNavigation: boolean;
  latitude: number;
  longitude: number;
  markers: PeopleMapMarker[];
}) {
  const isExpanded = usePaintExpand();
  const offsets = layoutSpiderfy(markers.length);

  return (
    <>
      <SpiderfyAnchorMarker
        isExpanded={isExpanded}
        latitude={latitude}
        longitude={longitude}
        markers={markers}
        offsets={offsets}
      />
      {markers.map((marker, index) => {
        const offset = offsets[index];
        if (offset === undefined) {
          return null;
        }
        return (
          <PersonSpiderfyPin
            disableChipNavigation={disableChipNavigation}
            isExpanded={isExpanded}
            key={marker.id}
            latitude={latitude}
            longitude={longitude}
            marker={marker}
            offset={offset}
          />
        );
      })}
    </>
  );
}
