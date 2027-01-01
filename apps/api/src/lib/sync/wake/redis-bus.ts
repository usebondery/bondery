import { parseJson } from "@bondery/helpers/boundary";
import { syncTableKeySchema } from "@bondery/schemas/sync";
import type { Redis } from "ioredis";
import { z } from "zod";
import type { SyncWakeBus, SyncWakeEvent } from "./types.js";

const WAKE_BROADCAST_CHANNEL = "sync:wake";

/** Every API instance that uses this Redis can write to the channel, and so can an older release. */
const wakeBusEnvelopeSchema = z.object({
  event: z.object({
    affectedTables: z.array(syncTableKeySchema),
    serverSequence: z.number(),
    sourceDeviceId: z.string().optional(),
  }),
  userId: z.string().min(1),
});

type WakeBusEnvelope = z.output<typeof wakeBusEnvelopeSchema>;

async function connectRedisIfNeeded(client: Redis): Promise<void> {
  if (client.status === "ready" || client.status === "connecting") {
    return;
  }
  await client.connect();
}

export class RedisSyncWakeBus implements SyncWakeBus {
  private handler: ((userId: string, event: SyncWakeEvent) => void) | null = null;
  private readonly onMessage = (channel: string, message: string): void => {
    if (channel !== WAKE_BROADCAST_CHANNEL) {
      return;
    }
    try {
      const { event, userId } = parseJson(message, wakeBusEnvelopeSchema, "sync wake channel");
      this.handler?.(userId, event);
    } catch {
      // Ignore malformed messages
    }
  };

  private readonly publisher: Redis;
  private readonly subscriber: Redis;

  constructor(publisher: Redis, subscriber: Redis) {
    this.publisher = publisher;
    this.subscriber = subscriber;
  }

  async publish(userId: string, event: SyncWakeEvent): Promise<void> {
    const envelope: WakeBusEnvelope = { event, userId };
    await this.publisher.publish(WAKE_BROADCAST_CHANNEL, JSON.stringify(envelope));
  }

  async start(onMessage: (userId: string, event: SyncWakeEvent) => void): Promise<void> {
    this.handler = onMessage;
    await connectRedisIfNeeded(this.subscriber);
    await connectRedisIfNeeded(this.publisher);
    this.subscriber.on("message", this.onMessage);
    await this.subscriber.subscribe(WAKE_BROADCAST_CHANNEL);
  }

  async stop(): Promise<void> {
    this.handler = null;
    this.subscriber.removeListener("message", this.onMessage);
    if (this.subscriber.status === "ready") {
      await this.subscriber.unsubscribe(WAKE_BROADCAST_CHANNEL);
    }
  }

  isSubscriberConnected(): boolean {
    return this.subscriber.status === "ready";
  }
}
