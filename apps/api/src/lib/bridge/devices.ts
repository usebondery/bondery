/**
 * Register, heartbeat, and uninstall for one Bridge computer.
 */

import { Prisma, prisma } from "@bondery/db";
import { generateId } from "@bondery/helpers/ids";
import type {
  BridgeDevice,
  BridgeHeartbeatRequest,
  BridgeHeartbeatResponse,
  BridgePlatform,
} from "@bondery/schemas/bridge";
import { isForeignKeyViolation, isUniqueViolation } from "../../domains/_shared/prisma-helpers.js";
import { unauthorized } from "../platform/errors/http-errors.js";
import { resolveOAuthGrantId, revokeOAuthGrant } from "./grant.js";
import { bridgeRunWindow } from "./schedule.js";

type RegisterInput = {
  appVersion: string;
  clientId: string;
  installId: string;
  name: string;
  platform: BridgePlatform;
  sessionId: string;
  userId: string;
};

type RegisterResult = {
  created: boolean;
  device: BridgeDevice;
};

function rejectMissingGrant(): never {
  throw unauthorized("Unauthorized - Please log in", "auth_required");
}

function rejectMissingDevice(): never {
  throw unauthorized("Register this computer before this call", "bridge_device_required");
}

function toBridgeDevice(row: {
  appVersion: string;
  id: string;
  installId: string;
  lastSeenAt: Date;
  name: string;
  platform: string;
  signedOutAt: Date | null;
}): BridgeDevice {
  if (row.platform !== "macos" && row.platform !== "windows") {
    throw new Error(`Bridge device ${row.id} has platform ${row.platform}`);
  }
  return {
    appVersion: row.appVersion,
    id: row.id,
    installId: row.installId,
    lastSeenAt: row.lastSeenAt.toISOString(),
    name: row.name,
    platform: row.platform,
    signedOutAt: row.signedOutAt ? row.signedOutAt.toISOString() : null,
  };
}

async function requireGrantId(clientId: string, sessionId: string): Promise<string> {
  const grantId = await resolveOAuthGrantId({ clientId, sid: sessionId });
  if (!grantId) {
    rejectMissingGrant();
  }
  return grantId;
}

async function updateDevice(
  installId: string,
  userId: string,
  grantId: string,
  input: RegisterInput,
): Promise<BridgeDevice> {
  const existing = await prisma.bridgeDevice.findUnique({
    select: { id: true, oauthGrantId: true },
    where: { userId_installId: { installId, userId } },
  });
  if (!existing) {
    throw new Error("Bridge device row disappeared during registration");
  }
  const freshGrant = existing.oauthGrantId !== grantId;
  const row = await prisma.bridgeDevice.update({
    data: {
      appVersion: input.appVersion,
      lastSeenAt: new Date(),
      name: input.name,
      oauthGrantId: grantId,
      platform: input.platform,
      ...(freshGrant ? { signedOutAt: null } : {}),
    },
    where: { id: existing.id },
  });
  return toBridgeDevice(row);
}

/** Create the computer, or update it when this user already registered the install id. */
export async function registerBridgeDevice(input: RegisterInput): Promise<RegisterResult> {
  const grantId = await requireGrantId(input.clientId, input.sessionId);
  const now = new Date();
  try {
    const row = await prisma.bridgeDevice.create({
      data: {
        appVersion: input.appVersion,
        id: generateId(),
        installId: input.installId,
        lastSeenAt: now,
        name: input.name,
        oauthGrantId: grantId,
        platform: input.platform,
        userId: input.userId,
      },
    });
    return { created: true, device: toBridgeDevice(row) };
  } catch (error) {
    if (!isUniqueViolation(error)) {
      throw error;
    }
  }
  return {
    created: false,
    device: await updateDevice(input.installId, input.userId, grantId, input),
  };
}

/** Store the version and connector states. The LinkedIn window is computed, not sent by the client. */
export async function heartbeatBridgeDevice(input: {
  appVersion: string;
  connectors: BridgeHeartbeatRequest["connectors"];
  deviceId: string;
  userId: string;
}): Promise<BridgeHeartbeatResponse> {
  const linkedin = await bridgeRunWindow(prisma, input.userId, "linkedin");
  const now = new Date();
  const nextRunAt = new Date(linkedin.nextAllowedAt);
  const latest = new Map<string, BridgeHeartbeatRequest["connectors"][number]>();
  for (const connector of input.connectors) {
    latest.set(connector.connector, connector);
  }

  try {
    await prisma.$transaction(async (tx) => {
      const updated = await tx.bridgeDevice.updateMany({
        data: { appVersion: input.appVersion, lastSeenAt: now },
        where: { id: input.deviceId, userId: input.userId },
      });
      if (updated.count !== 1) {
        rejectMissingDevice();
      }
      for (const connector of latest.values()) {
        await tx.bridgeDeviceConnector.upsert({
          create: {
            accountLabel: connector.accountLabel,
            accountRef: connector.accountRef,
            connector: connector.connector,
            deviceId: input.deviceId,
            nextRunAt,
            status: connector.status,
          },
          update: {
            accountLabel: connector.accountLabel,
            accountRef: connector.accountRef,
            nextRunAt,
            status: connector.status,
          },
          where: {
            deviceId_connector: { connector: connector.connector, deviceId: input.deviceId },
          },
        });
      }
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && isForeignKeyViolation(error)) {
      rejectMissingDevice();
    }
    throw error;
  }

  const row = await prisma.bridgeDevice.findFirst({
    where: { id: input.deviceId, userId: input.userId },
  });
  if (!row) {
    rejectMissingDevice();
  }
  return { connectors: { linkedin }, device: toBridgeDevice(row) };
}

/**
 * End this computer.
 * The token family is revoked first. The device row is deleted second.
 */
export async function uninstallBridgeDevice(input: {
  deviceId: string;
  userId: string;
}): Promise<void> {
  const device = await prisma.bridgeDevice.findFirst({
    select: { id: true, oauthGrantId: true },
    where: { id: input.deviceId, userId: input.userId },
  });
  if (!device) {
    rejectMissingDevice();
  }
  if (!device.oauthGrantId) {
    throw new Error(`Bridge device ${device.id} has no token family`);
  }
  await revokeOAuthGrant(device.oauthGrantId);
  try {
    await prisma.bridgeDevice.delete({ where: { id: device.id } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return;
    }
    throw error;
  }
}

export type { RegisterResult };
export { toBridgeDevice };
