type LngLat = [longitude: number, latitude: number];

/** Room for a pin and for the round buttons in the corners. The zoom stops at street level. */
const FIT_MARKERS_OPTIONS = {
  maxZoom: 15,
  padding: { bottom: 40, left: 72, right: 80, top: 40 },
};

/** South-west and north-east corners of the smallest box that holds every marker. */
function getMarkerBounds(
  markers: ReadonlyArray<{ latitude: number; longitude: number }>,
): [LngLat, LngLat] {
  const latitudes = markers.map((marker) => marker.latitude);
  const longitudes = markers.map((marker) => marker.longitude);
  return [
    [Math.min(...longitudes), Math.min(...latitudes)],
    [Math.max(...longitudes), Math.max(...latitudes)],
  ];
}

export { FIT_MARKERS_OPTIONS, getMarkerBounds };
