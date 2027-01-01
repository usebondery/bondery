const GIS_POINT_RE = /POINT\s*\(\s*(?<group1>[-\d.]+)\s+(?<group2>[-\d.]+)\s*\)/iu;
export type ShapeOperation = "insert" | "update" | "delete";

export interface ShapeRowMessage {
  /** The row id. `row-schemas.ts` checks it, so a materializer never skips a row. */
  id: string;
  operation: ShapeOperation;
  value: Record<string, unknown>;
}

export function readString(row: Record<string, unknown>, key: string): string | null {
  const value = row[key];
  if (value === null || value === undefined) {
    return null;
  }
  return String(value);
}

export function readNumber(row: Record<string, unknown>, key: string): number | null {
  const value = row[key];
  if (value === null || value === undefined) {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function readBoolInt(row: Record<string, unknown>, key: string): 1 | 0 {
  const value = row[key];
  if (value === true || value === 1 || value === "1" || value === "t") {
    return 1;
  }
  return 0;
}

export function parseGisPointLatLon(gisPoint: string | null): {
  latitude: number | null;
  longitude: number | null;
} {
  if (!gisPoint) {
    return { latitude: null, longitude: null };
  }

  const pointMatch = gisPoint.match(GIS_POINT_RE);
  if (pointMatch) {
    const longitude = Number(pointMatch[1]);
    const latitude = Number(pointMatch[2]);
    if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
      return { latitude, longitude };
    }
  }

  return { latitude: null, longitude: null };
}
