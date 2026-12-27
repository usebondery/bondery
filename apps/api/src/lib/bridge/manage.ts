/**
 * Webapp management for Bridge computers and run history.
 * `accountRef` is never selected.
 */

import { prisma } from "@bondery/db";
import type {
  BridgeConnector,
  BridgeDevice,
  BridgeDeviceListItem,
  BridgeRunListItem,
} from "@bondery/schemas/bridge";
import {
  bridgeConnectorSchema,
  bridgeConnectorStatusSchema,
  bridgeRunStatusSchema,
  bridgeTriggerSchema,
} from "@bondery/schemas/bridge";
import { buildPaginatedResponse, buildPaginationMeta } from "../data/pagination.js";
import { notFound } from "../platform/errors/http-errors.js";
import { toBridgeDevice } from "./devices.js";
import { revokeOAuthGrant } from "./grant.js";
import { toBridgeRunListItem } from "./runs.js";

function missingDevice(): never {
  throw notFound("Computer not found", "bridge_device_not_found");
}

/** Computers for this user, with connectors and the newest run. Signed-out rows stay. */
export async function listBridgeDevices(
  userId: string,
): Promise<{ devices: BridgeDeviceListItem[] }> {
  const rows = await prisma.bridgeDevice.findMany({
    orderBy: [{ lastSeenAt: "desc" }, { id: "asc" }],
    select: {
      appVersion: true,
      connectors: {
        orderBy: { connector: "asc" },
        select: {
          accountLabel: true,
          connector: true,
          nextRunAt: true,
          status: true,
        },
      },
      id: true,
      installId: true,
      lastSeenAt: true,
      name: true,
      platform: true,
      runs: {
        orderBy: [{ startedAt: "desc" }, { id: "asc" }],
        select: {
          errorCode: true,
          finishedAt: true,
          id: true,
          startedAt: true,
          status: true,
          trigger: true,
        },
        take: 1,
      },
      signedOutAt: true,
    },
    where: { userId },
  });

  return {
    devices: rows.map((row) => {
      const device = toBridgeDevice(row);
      const [last] = row.runs;
      return {
        appVersion: device.appVersion,
        connectors: row.connectors.map((connector) => ({
          accountLabel: connector.accountLabel,
          connector: bridgeConnectorSchema.parse(connector.connector),
          nextRunAt: connector.nextRunAt ? connector.nextRunAt.toISOString() : null,
          status: bridgeConnectorStatusSchema.parse(connector.status),
        })),
        id: device.id,
        installId: device.installId,
        lastRun: last
          ? {
              errorCode: last.errorCode,
              finishedAt: last.finishedAt ? last.finishedAt.toISOString() : null,
              id: last.id,
              startedAt: last.startedAt.toISOString(),
              status: bridgeRunStatusSchema.parse(last.status),
              trigger: bridgeTriggerSchema.parse(last.trigger),
            }
          : null,
        lastSeenAt: device.lastSeenAt,
        name: device.name,
        platform: device.platform,
        signedOutAt: device.signedOutAt,
      };
    }),
  };
}

/** Rename one computer owned by this user. */
export async function renameBridgeDevice(input: {
  deviceId: string;
  name: string;
  userId: string;
}): Promise<{ device: BridgeDevice }> {
  const updated = await prisma.bridgeDevice.updateMany({
    data: { name: input.name },
    where: { id: input.deviceId, userId: input.userId },
  });
  if (updated.count !== 1) {
    missingDevice();
  }
  const row = await prisma.bridgeDevice.findFirst({
    where: { id: input.deviceId, userId: input.userId },
  });
  if (!row) {
    missingDevice();
  }
  return { device: toBridgeDevice(row) };
}

/**
 * End the token family for one computer and mark it signed out.
 * The row stays so the settings list can show it.
 */
export async function signOutBridgeDevice(input: {
  deviceId: string;
  userId: string;
}): Promise<{ device: BridgeDevice }> {
  const device = await prisma.bridgeDevice.findFirst({
    where: { id: input.deviceId, userId: input.userId },
  });
  if (!device) {
    missingDevice();
  }
  if (device.oauthGrantId) {
    await revokeOAuthGrant(device.oauthGrantId);
  }
  const row = await prisma.bridgeDevice.update({
    data: { signedOutAt: device.signedOutAt ?? new Date() },
    where: { id: device.id },
  });
  return { device: toBridgeDevice(row) };
}

/** Run history for this user. `startedAt` descending, then `id` ascending. */
export async function listBridgeRuns(input: {
  connector?: BridgeConnector;
  deviceId?: string;
  limit: number;
  offset: number;
  userId: string;
}): Promise<{ pagination: ReturnType<typeof buildPaginationMeta>; runs: BridgeRunListItem[] }> {
  if (input.deviceId) {
    const device = await prisma.bridgeDevice.findFirst({
      select: { id: true },
      where: { id: input.deviceId, userId: input.userId },
    });
    if (!device) {
      missingDevice();
    }
  }

  const where = {
    userId: input.userId,
    ...(input.deviceId ? { deviceId: input.deviceId } : {}),
    ...(input.connector ? { connector: input.connector } : {}),
  };
  const [rows, totalCount] = await Promise.all([
    prisma.bridgeRun.findMany({
      orderBy: [{ startedAt: "desc" }, { id: "asc" }],
      skip: input.offset,
      take: input.limit,
      where,
    }),
    prisma.bridgeRun.count({ where }),
  ]);
  const runs = rows.map((row) => toBridgeRunListItem(row));
  return buildPaginatedResponse(
    "runs",
    runs,
    buildPaginationMeta({
      itemCount: runs.length,
      limit: input.limit,
      offset: input.offset,
      search: null,
      sort: "startedAtDesc",
      totalCount,
    }),
  );
}
