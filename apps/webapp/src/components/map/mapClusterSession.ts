// biome-ignore-all lint/nursery/useReactCompiler: intentional ref sync for React Compiler
import type { MapRef } from "@vis.gl/react-maplibre";
import { useEffect, useRef, useState } from "react";
import type Supercluster from "supercluster";
import type { ClusterFeature, PointFeature } from "supercluster";
import {
  AUTO_SPIDERFY_MAX_COUNT,
  isSamePlaceCluster,
  retainSpiderfyMarkers,
  SAME_PLACE_ZOOM,
  type SpiderfyLeaf,
  shouldAutoSpiderfy,
  shouldSpiderfyOnClick,
} from "./mapSpiderfy";
import type { PeopleMapMarker } from "./PeopleMap";

const MAX_LATITUDE = 90;
/**
 * Supercluster `getLeaves` defaults to 10 (`limit || 10`). Infinity is a
 * number, so the default does not kick in and a large Prague cluster still fans.
 */
const CLUSTER_LEAVES_LIMIT = Number.POSITIVE_INFINITY;

type ClusterPointProperties = {
  markerId: string;
};

type MapClusterItem = ClusterFeature<ClusterPointProperties> | PointFeature<ClusterPointProperties>;

type SpiderfySession = {
  clusterId: number;
  latitude: number;
  longitude: number;
  markers: PeopleMapMarker[];
};

type FlyGate = {
  generation: number;
  isPending: boolean;
};

function isFiniteCoordinate(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function readPointCoordinates(
  coordinates: unknown,
): { latitude: number; longitude: number } | null {
  if (!Array.isArray(coordinates) || coordinates.length < 2) {
    return null;
  }
  const [longitude, latitude] = coordinates;
  if (!isFiniteCoordinate(longitude) || !isFiniteCoordinate(latitude)) {
    return null;
  }
  if (Math.abs(latitude) > MAX_LATITUDE) {
    return null;
  }
  return { latitude, longitude };
}

function collectClusterLeaves(
  clusterIndex: Supercluster<ClusterPointProperties>,
  clusterId: number,
  markersById: Map<string, PeopleMapMarker>,
): { leaves: SpiderfyLeaf[]; markers: PeopleMapMarker[] } {
  const features = clusterIndex.getLeaves(clusterId, CLUSTER_LEAVES_LIMIT);
  const leaves: SpiderfyLeaf[] = [];
  const markers: PeopleMapMarker[] = [];

  for (const feature of features) {
    const coords = readPointCoordinates(feature.geometry?.coordinates);
    if (coords) {
      leaves.push(coords);
    }
    const { markerId } = feature.properties;
    if (!markerId) {
      continue;
    }
    const marker = markersById.get(markerId);
    if (!marker) {
      continue;
    }
    markers.push(marker);
  }

  return { leaves, markers };
}

function isSpiderfiedCluster(
  clusterId: number,
  coords: { latitude: number; longitude: number },
  sessions: readonly SpiderfySession[],
): boolean {
  for (const session of sessions) {
    if (clusterId === session.clusterId) {
      return true;
    }
    if (
      isSamePlaceCluster([coords, { latitude: session.latitude, longitude: session.longitude }])
    ) {
      return true;
    }
  }
  return false;
}

function spiderfySessionKey(session: SpiderfySession): string {
  const ids = session.markers.map((marker) => marker.id);
  ids.sort((a, b) => a.localeCompare(b));
  return ids.join(",");
}

function mergeSpiderfySessions(
  click: SpiderfySession | null,
  auto: readonly SpiderfySession[],
): SpiderfySession[] {
  if (click === null) {
    return [...auto];
  }
  if (isSpiderfiedCluster(click.clusterId, click, auto)) {
    return [...auto];
  }
  return [click, ...auto];
}

function cancelFly(gate: FlyGate): void {
  gate.generation += 1;
  gate.isPending = false;
}

function expandMixedCluster(
  map: MapRef,
  coords: { latitude: number; longitude: number },
  expansionZoom: number,
  flyGate: FlyGate,
  setSpiderfy: (session: SpiderfySession | null) => void,
): void {
  cancelFly(flyGate);
  setSpiderfy(null);
  map.easeTo({
    center: [coords.longitude, coords.latitude],
    zoom: Math.min(expansionZoom, map.getMaxZoom()),
  });
}

function spiderfySamePlace(
  map: MapRef,
  session: SpiderfySession,
  flyGate: FlyGate,
  setSpiderfy: (session: SpiderfySession | null) => void,
): void {
  const autoSized = session.markers.length <= AUTO_SPIDERFY_MAX_COUNT;
  if (map.getZoom() >= SAME_PLACE_ZOOM) {
    cancelFly(flyGate);
    if (!autoSized) {
      setSpiderfy(session);
    }
    return;
  }

  const generation = flyGate.generation + 1;
  flyGate.generation = generation;
  flyGate.isPending = true;
  setSpiderfy(null);
  map.easeTo({
    center: [session.longitude, session.latitude],
    zoom: SAME_PLACE_ZOOM,
  });
  map.once("moveend", () => {
    if (flyGate.generation !== generation) {
      return;
    }
    flyGate.isPending = false;
    if (!autoSized) {
      setSpiderfy(session);
    }
  });
}

function openClusterOnClick(input: {
  clusterIndex: Supercluster<ClusterPointProperties>;
  feature: ClusterFeature<ClusterPointProperties>;
  flyGate: FlyGate;
  map: MapRef;
  markersById: Map<string, PeopleMapMarker>;
  setSpiderfy: (session: SpiderfySession | null) => void;
}): void {
  const coords = readPointCoordinates(input.feature.geometry?.coordinates);
  if (!coords) {
    return;
  }

  const clusterId = input.feature.properties.cluster_id;
  const { leaves, markers } = collectClusterLeaves(
    input.clusterIndex,
    clusterId,
    input.markersById,
  );
  const expansionZoom = input.clusterIndex.getClusterExpansionZoom(clusterId);

  if (
    !shouldSpiderfyOnClick({
      expansionZoom,
      leaves,
      maxZoom: input.clusterIndex.options.maxZoom,
    })
  ) {
    expandMixedCluster(input.map, coords, expansionZoom, input.flyGate, input.setSpiderfy);
    return;
  }

  if (markers.length === 0) {
    return;
  }

  spiderfySamePlace(
    input.map,
    {
      clusterId,
      latitude: coords.latitude,
      longitude: coords.longitude,
      markers,
    },
    input.flyGate,
    input.setSpiderfy,
  );
}

function collectAutoSpiderfySessions(input: {
  clusterIndex: Supercluster<ClusterPointProperties>;
  items: readonly MapClusterItem[];
  markersById: Map<string, PeopleMapMarker>;
  zoom: number;
}): SpiderfySession[] {
  const sessions: SpiderfySession[] = [];
  for (const feature of input.items) {
    if (!("cluster" in feature.properties) || !feature.properties.cluster) {
      continue;
    }
    const count = feature.properties.point_count;
    if (count < 2 || count > AUTO_SPIDERFY_MAX_COUNT) {
      continue;
    }
    const coords = readPointCoordinates(feature.geometry?.coordinates);
    if (!coords) {
      continue;
    }
    const clusterId = feature.properties.cluster_id;
    const { leaves, markers } = collectClusterLeaves(
      input.clusterIndex,
      clusterId,
      input.markersById,
    );
    if (
      !shouldAutoSpiderfy({
        expansionZoom: input.clusterIndex.getClusterExpansionZoom(clusterId),
        leaves,
        maxZoom: input.clusterIndex.options.maxZoom,
        zoom: input.zoom,
      })
    ) {
      continue;
    }
    if (markers.length < 2) {
      continue;
    }
    sessions.push({
      clusterId,
      latitude: coords.latitude,
      longitude: coords.longitude,
      markers,
    });
  }
  return sessions;
}

type ClusterView = {
  items: MapClusterItem[];
  zoom: number;
};

function useClusterItems(
  map: MapRef | undefined,
  clusterIndex: Supercluster<ClusterPointProperties>,
): ClusterView {
  const [view, setView] = useState<ClusterView>({ items: [], zoom: 0 });

  useEffect(() => {
    if (!map) {
      return;
    }

    const refresh = () => {
      try {
        const bounds = map.getBounds();
        if (!bounds || bounds.isEmpty()) {
          setView({ items: [], zoom: map.getZoom() });
          return;
        }

        const zoom = map.getZoom();
        const next = clusterIndex.getClusters(
          [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()],
          Math.max(0, Math.floor(zoom)),
        );
        setView({ items: next as MapClusterItem[], zoom });
      } catch {
        setView({ items: [], zoom: 0 });
      }
    };

    const onLoad = () => {
      refresh();
    };

    if (map.isStyleLoaded()) {
      refresh();
    } else {
      map.once("load", onLoad);
    }

    map.on("moveend", refresh);
    map.on("zoomend", refresh);

    return () => {
      map.off("load", onLoad);
      map.off("moveend", refresh);
      map.off("zoomend", refresh);
    };
  }, [map, clusterIndex]);

  return view;
}

function useSpiderfySession(
  map: MapRef | undefined,
  clusterIndex: Supercluster<ClusterPointProperties>,
  markersById: Map<string, PeopleMapMarker>,
): {
  handleClusterClick: (feature: ClusterFeature<ClusterPointProperties>) => void;
  spiderfy: SpiderfySession | null;
} {
  const [spiderfy, setSpiderfy] = useState<SpiderfySession | null>(null);
  const [indexForSession, setIndexForSession] = useState(clusterIndex);
  const flyGateRef = useRef<FlyGate>({ generation: 0, isPending: false });

  if (clusterIndex !== indexForSession) {
    setIndexForSession(clusterIndex);
    const presentIds = new Set(markersById.keys());
    setSpiderfy((current) => {
      if (current === null) {
        return null;
      }
      const markers = retainSpiderfyMarkers(current.markers, presentIds);
      if (markers === null) {
        return null;
      }
      return { ...current, markers };
    });
  }

  useEffect(() => {
    if (!map) {
      return;
    }

    const onZoomStart = () => {
      if (flyGateRef.current.isPending) {
        return;
      }
      cancelFly(flyGateRef.current);
      setSpiderfy(null);
    };

    const onBackgroundClick = () => {
      cancelFly(flyGateRef.current);
      setSpiderfy(null);
    };

    map.on("zoomstart", onZoomStart);
    map.on("click", onBackgroundClick);

    return () => {
      map.off("zoomstart", onZoomStart);
      map.off("click", onBackgroundClick);
    };
  }, [map]);

  const handleClusterClick = (feature: ClusterFeature<ClusterPointProperties>) => {
    if (!map) {
      return;
    }
    openClusterOnClick({
      clusterIndex,
      feature,
      flyGate: flyGateRef.current,
      map,
      markersById,
      setSpiderfy,
    });
  };

  return { handleClusterClick, spiderfy };
}

export type { ClusterPointProperties, MapClusterItem, SpiderfySession };
export {
  collectAutoSpiderfySessions,
  isFiniteCoordinate,
  isSpiderfiedCluster,
  mergeSpiderfySessions,
  readPointCoordinates,
  spiderfySessionKey,
  useClusterItems,
  useSpiderfySession,
};
