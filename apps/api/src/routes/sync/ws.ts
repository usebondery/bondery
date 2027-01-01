import { prisma } from "@bondery/db";
import { parseSyncWsClientMessage } from "@bondery/schemas/sync";
import websocket from "@fastify/websocket";
import type { RawData, WebSocket } from "ws";
import type { AppRoutePlugin } from "../../lib/platform/fastify-types.js";
import { getLastServerSequence } from "../../lib/sync/idempotency.js";
import { requireSyncWakeRuntime, type SyncWakeSocket } from "../../lib/sync/wake/index.js";

function toSyncWakeSocket(socket: WebSocket): SyncWakeSocket {
  return {
    close: (code, reason) => socket.close(code, reason),
    get readyState() {
      return socket.readyState;
    },
    send: (data) => socket.send(data),
  };
}

function isAllowedOrigin(origin: string | undefined, allowedOrigins: string[]): boolean {
  if (!origin) {
    return true;
  }
  return allowedOrigins.includes(origin);
}

export const syncWsRoutes: AppRoutePlugin = async (fastify): Promise<void> => {
  await fastify.register(websocket);

  const allowedOrigins = [
    fastify.config.BONDERY_PUBLIC_WEBAPP_URL,
    fastify.config.BONDERY_PUBLIC_WEBSITE_URL,
    ...fastify.config.BONDERY_PUBLIC_EXTRA_ALLOWED_ORIGINS.split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  ].filter(Boolean);

  fastify.get(
    "/ws",
    {
      config: {
        rateLimit: false,
      },
      websocket: true,
    },
    async (socket, request) => {
      const { origin } = request.headers;
      if (!isAllowedOrigin(origin, allowedOrigins)) {
        socket.close(1008, "origin not allowed");
        return;
      }

      const rawTicket =
        typeof request.query === "object" && request.query !== null
          ? (request.query as { ticket?: unknown }).ticket
          : undefined;
      const ticket = typeof rawTicket === "string" ? rawTicket : "";

      if (!ticket) {
        socket.close(1008, "missing ticket");
        return;
      }

      const runtime = requireSyncWakeRuntime();
      const userId = await runtime.tickets.consume(ticket);
      if (!userId) {
        socket.close(1008, "invalid ticket");
        return;
      }

      const wakeSocket = toSyncWakeSocket(socket);
      runtime.hub.register(userId, wakeSocket);

      try {
        const serverSequence = await getLastServerSequence(prisma, userId);
        runtime.hub.sendHello(userId, serverSequence);
      } catch (error) {
        request.log.error({ err: error, userId }, "sync wake hello failed");
      }

      socket.on("message", (raw: RawData) => {
        try {
          const text = typeof raw === "string" ? raw : raw.toString("utf8");
          const message = parseSyncWsClientMessage(JSON.parse(text) as unknown);
          if (message?.type === "pong") {
            runtime.hub.onPong(wakeSocket);
          }
        } catch {
          // Ignore malformed client messages
        }
      });

      socket.on("close", () => {
        runtime.hub.unregister(wakeSocket);
      });

      socket.on("error", () => {
        runtime.hub.unregister(wakeSocket);
      });
    },
  );
};
