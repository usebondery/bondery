"use client";

import dynamic from "next/dynamic";
import type { MapSelfLocation } from "./useMapGeolocation";

const PeopleMapClient = dynamic(
  () => import("./PeopleMapClient").then((mod) => mod.PeopleMapClient),
  { ssr: false },
);

export interface PeopleMapMarker {
  avatarUrl?: string | null;
  firstName?: string;
  headline?: string | null;
  href?: string;
  id: string;
  lastName?: string | null;
  latitude: number;
  location?: string | null;
  longitude: number;
  name: string;
  /** Person id for hover preview when `id` is not the person id (address pins). */
  personId?: string;
  /** Set for a pin that stands for a place. It shows the emoji, not the photo of a person. */
  place?: { address: string; emoji: string; label: string };
}

export interface PeopleMapFocus {
  latitude: number;
  longitude: number;
  token: string;
  zoom?: number;
}

export interface MapBounds {
  maxLat: number;
  maxLon: number;
  minLat: number;
  minLon: number;
}

/** Map center + zoom (URL camera sync and viewport listeners). */
export interface MapCamera {
  latitude: number;
  longitude: number;
  zoom: number;
}

export interface PeopleMapSelfMarker {
  ariaLabel: string;
  avatarUrl: string | null;
  displayName: string;
}

/** Optional control above the zoom pair (map page only). */
export interface PeopleMapMyLocationControl {
  ariaLabel: string;
  disabled: boolean;
  disabledTooltip?: string;
  loading: boolean;
  onClick: () => void;
}

export interface PeopleMapProps {
  center?: [number, number];
  disableAutoFit?: boolean;
  disableChipNavigation?: boolean;
  /** Pin-query status on the map control overlay. Null hides the chip. */
  fetchingStatus?: string | null;
  /** Open with every marker in view. `center` and `zoom` still apply to a single marker. */
  fitOnLoad?: boolean;
  /** On a phone, drop the border, radius and shadow for a map that spans the screen. */
  flushOnPhone?: boolean;
  focus?: PeopleMapFocus | null;
  /** A number is in px. */
  height?: number | string;
  /** Drop the border, radius and shadow at every width, for a map inside a card. */
  hideFrame?: boolean;
  hideZoomControls?: boolean;
  /** Force the map skeleton (in addition to waiting for MapLibre ready). */
  loading?: boolean;
  markers: PeopleMapMarker[];
  myLocationControl?: PeopleMapMyLocationControl | null;
  onBoundsChange?: (bounds: MapBounds) => void;
  /** Fires on moveend/zoomend/load with the current center and zoom. */
  onCameraChange?: (camera: MapCamera) => void;
  /** Fires once when MapLibre style is loaded and the map is interactive. */
  onReady?: () => void;
  onVisibleMarkerIdsChange?: (markerIds: string[]) => void;
  scrollWheelZoom?: boolean;
  selfLocation?: MapSelfLocation | null;
  selfMarker?: PeopleMapSelfMarker | null;
  zoom?: number;
}

export function PeopleMap({
  markers,
  center,
  zoom = 13,
  height = 360,
  scrollWheelZoom = true,
  focus,
  hideFrame = false,
  hideZoomControls = false,
  loading = false,
  onVisibleMarkerIdsChange,
  onBoundsChange,
  onCameraChange,
  onReady,
  disableAutoFit = false,
  disableChipNavigation = false,
  fetchingStatus = null,
  fitOnLoad = false,
  flushOnPhone = false,
  myLocationControl = null,
  selfLocation = null,
  selfMarker = null,
}: PeopleMapProps) {
  return (
    <PeopleMapClient
      center={center}
      disableAutoFit={disableAutoFit}
      disableChipNavigation={disableChipNavigation}
      fetchingStatus={fetchingStatus}
      fitOnLoad={fitOnLoad}
      flushOnPhone={flushOnPhone}
      focus={focus}
      height={height}
      hideFrame={hideFrame}
      hideZoomControls={hideZoomControls}
      loading={loading}
      markers={markers}
      myLocationControl={myLocationControl}
      onBoundsChange={onBoundsChange}
      onCameraChange={onCameraChange}
      onReady={onReady}
      onVisibleMarkerIdsChange={onVisibleMarkerIdsChange}
      scrollWheelZoom={scrollWheelZoom}
      selfLocation={selfLocation}
      selfMarker={selfMarker}
      zoom={zoom}
    />
  );
}
