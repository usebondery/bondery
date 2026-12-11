"use client";

import { PersonAvatarTooltip } from "@bondery/mantine-next";
import { Marker, type MarkerEvent, useMap } from "@vis.gl/react-maplibre";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import Supercluster, { type ClusterFeature, type PointFeature } from "supercluster";
import { useMapCommonTranslations } from "@/lib/i18n/generated/hooks";
import { routeAssert } from "@/lib/navigation/route/assert";
import { firstNonEmpty } from "@/lib/shared/nonEmpty";
import {
  type ClusterPointProperties,
  collectAutoSpiderfySessions,
  isFiniteCoordinate,
  isSpiderfiedCluster,
  type MapClusterItem,
  mergeSpiderfySessions,
  readPointCoordinates,
  type SpiderfySession,
  spiderfySessionKey,
  useClusterItems,
  useSpiderfySession,
} from "./mapClusterSession";
import { ClusterMapBubble, PersonMapAvatarMarker } from "./mapMarkerIcons";
import type { PeopleMapMarker } from "./PeopleMap";
import { SpiderfiedPlaceMarkers } from "./SpiderfiedPlaceMarkers";

const PATTERN = /\s+/u;
const CLUSTER_RADIUS_PX = 50;

function PersonPointMarker({
  disableChipNavigation,
  marker,
}: {
  disableChipNavigation: boolean;
  marker: PeopleMapMarker;
}) {
  const router = useRouter();
  const nameParts = marker.name.trim().split(PATTERN).filter(Boolean);
  const firstName = firstNonEmpty(marker.firstName, nameParts[0]) ?? marker.name;
  const lastName = marker.lastName ?? (nameParts.length > 1 ? nameParts.slice(1).join(" ") : null);
  const canNavigate = Boolean(marker.href) && !disableChipNavigation;

  return (
    <Marker
      anchor="center"
      latitude={marker.latitude}
      longitude={marker.longitude}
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
    </Marker>
  );
}

function ClusterCountMarker({
  ariaLabel,
  clusterFeature,
  coords,
  count,
  onClusterClick,
}: {
  ariaLabel: string;
  clusterFeature: ClusterFeature<ClusterPointProperties>;
  coords: { latitude: number; longitude: number };
  count: number;
  onClusterClick: (feature: ClusterFeature<ClusterPointProperties>) => void;
}) {
  return (
    <Marker
      anchor="center"
      latitude={coords.latitude}
      longitude={coords.longitude}
      onClick={(event: MarkerEvent<MouseEvent>) => {
        event.originalEvent.stopPropagation();
        onClusterClick(clusterFeature);
      }}
      style={{ cursor: "pointer" }}
    >
      <ClusterMapBubble ariaLabel={ariaLabel} count={count} />
    </Marker>
  );
}

function ClusterOrPersonMarker({
  clusterAriaLabel,
  disableChipNavigation,
  feature,
  markersById,
  onClusterClick,
  sessions,
}: {
  clusterAriaLabel: (count: number) => string;
  disableChipNavigation: boolean;
  feature: MapClusterItem;
  markersById: Map<string, PeopleMapMarker>;
  onClusterClick: (feature: ClusterFeature<ClusterPointProperties>) => void;
  sessions: readonly SpiderfySession[];
}) {
  const coords = readPointCoordinates(feature.geometry?.coordinates);
  if (!coords) {
    return null;
  }

  if ("cluster" in feature.properties && feature.properties.cluster) {
    const clusterFeature = feature as ClusterFeature<ClusterPointProperties>;
    const count = clusterFeature.properties.point_count;
    if (isSpiderfiedCluster(clusterFeature.properties.cluster_id, coords, sessions)) {
      return null;
    }
    return (
      <ClusterCountMarker
        ariaLabel={clusterAriaLabel(count)}
        clusterFeature={clusterFeature}
        coords={coords}
        count={count}
        onClusterClick={onClusterClick}
      />
    );
  }

  const pointFeature = feature as PointFeature<ClusterPointProperties>;
  const marker = markersById.get(pointFeature.properties.markerId);
  if (!marker) {
    return null;
  }

  return <PersonPointMarker disableChipNavigation={disableChipNavigation} marker={marker} />;
}

export function ClusteredPersonMarkers({
  markers,
  disableChipNavigation,
}: {
  disableChipNavigation: boolean;
  markers: PeopleMapMarker[];
}) {
  const { current: map } = useMap();
  const t = useMapCommonTranslations();

  const validMarkers = useMemo(
    () =>
      markers.filter(
        (marker) => isFiniteCoordinate(marker.latitude) && isFiniteCoordinate(marker.longitude),
      ),
    [markers],
  );

  const markersById = useMemo(() => {
    const mapById = new Map<string, PeopleMapMarker>();
    for (const marker of validMarkers) {
      mapById.set(marker.id, marker);
    }
    return mapById;
  }, [validMarkers]);

  const clusterIndex = useMemo(() => {
    const index = new Supercluster<ClusterPointProperties>({
      maxZoom: 20,
      radius: CLUSTER_RADIUS_PX,
    });

    // MultiPoint input is accepted since 9.0, but a person is one coordinate.
    const points: PointFeature<ClusterPointProperties>[] = validMarkers.map((marker) => ({
      geometry: {
        coordinates: [marker.longitude, marker.latitude],
        type: "Point",
      },
      properties: { markerId: marker.id },
      type: "Feature",
    }));

    index.load(points);
    return index;
  }, [validMarkers]);

  const { items, zoom } = useClusterItems(map, clusterIndex);
  const { handleClusterClick, spiderfy } = useSpiderfySession(map, clusterIndex, markersById);
  const autoSessions = useMemo(
    () => collectAutoSpiderfySessions({ clusterIndex, items, markersById, zoom }),
    [clusterIndex, items, markersById, zoom],
  );
  const sessions = mergeSpiderfySessions(spiderfy, autoSessions);

  return (
    <>
      {sessions.map((session) => (
        <SpiderfiedPlaceMarkers
          disableChipNavigation={disableChipNavigation}
          key={spiderfySessionKey(session)}
          latitude={session.latitude}
          longitude={session.longitude}
          markers={session.markers}
        />
      ))}
      {items.map((feature) => (
        <ClusterOrPersonMarker
          clusterAriaLabel={(count) => t("ClusterCountAria", { count })}
          disableChipNavigation={disableChipNavigation}
          feature={feature}
          key={
            "cluster" in feature.properties && feature.properties.cluster
              ? `cluster-${feature.properties.cluster_id}`
              : `point-${feature.properties.markerId}`
          }
          markersById={markersById}
          onClusterClick={handleClusterClick}
          sessions={sessions}
        />
      ))}
    </>
  );
}
