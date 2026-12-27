/**
 * Binds `X-Bondery-Bridge-Device` to a computer owned by this user and this token family.
 * `POST /bridge/devices` does not call this. That route creates the computer.
 */

import { prisma } from "@bondery/db";
import { isValidUuid } from "@bondery/helpers/ids";
import type { FastifyRequest } from "fastify";
import { unauthorized } from "../platform/errors/http-errors.js";
import { resolveOAuthGrantId } from "./grant.js";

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

function rejectUnboundDevice(): never {
  throw unauthorized("Register this computer before this call", "bridge_device_required");
}

/**
 * Require a device of this user whose grant is the caller's token family.
 * A signed-out computer fails before the grant compare, so the client can register again.
 */
export async function bindBridgeDevice(request: FastifyRequest): Promise<void> {
  const user = request.authUser;
  const clientId = user?.clientId ?? "";
  const sessionId = user?.sessionId ?? "";
  const userId = user?.id ?? "";
  if (clientId.length === 0 || sessionId.length === 0 || userId.length === 0) {
    throw unauthorized("Unauthorized - Please log in", "auth_required");
  }

  const deviceId = headerValue(request);
  if (!deviceId || !isValidUuid(deviceId)) {
    rejectUnboundDevice();
  }

  const device = await prisma.bridgeDevice.findFirst({
    select: { id: true, oauthGrantId: true, signedOutAt: true },
    where: { id: deviceId, userId },
  });
  if (!device) {
    rejectUnboundDevice();
  }
  if (device.signedOutAt) {
    throw unauthorized("This computer was signed out", "bridge_device_signed_out");
  }

  const grantId = await resolveOAuthGrantId({ clientId, sid: sessionId });
  if (!grantId || grantId !== device.oauthGrantId) {
    rejectUnboundDevice();
  }

  deviceIds.set(request, device.id);
}

export function bridgeDeviceId(request: FastifyRequest): string | null {
  return deviceIds.get(request) ?? null;
}

/** Device id stored by {@link bindBridgeDevice}. Registration does not call this. */
export function requireBridgeDeviceId(request: FastifyRequest): string {
  const deviceId = bridgeDeviceId(request);
  if (!deviceId) {
    rejectUnboundDevice();
  }
  return deviceId;
}
