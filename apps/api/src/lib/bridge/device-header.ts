/**
 * Reads `X-Bondery-Bridge-Device` when the caller sends it.
 * Device ownership checks arrive with the device routes.
 */

import type { FastifyRequest } from "fastify";

const BRIDGE_DEVICE_HEADER = "x-bondery-bridge-device";

const deviceIds = new WeakMap<FastifyRequest, string>();

function headerValue(request: FastifyRequest): string | null {
  const raw = request.headers[BRIDGE_DEVICE_HEADER];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** Store the header value when it is present. An absent header stays unset. */
export function rememberBridgeDeviceHeader(request: FastifyRequest): void {
  const deviceId = headerValue(request);
  if (deviceId !== null) {
    deviceIds.set(request, deviceId);
  }
}

export function bridgeDeviceId(request: FastifyRequest): string | null {
  return deviceIds.get(request) ?? null;
}
