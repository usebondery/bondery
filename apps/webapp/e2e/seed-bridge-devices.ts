import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const E2E_USER_EMAIL = "e2e-agent@example.test";
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

type SyncSeedScenario = "empty" | "history" | "ok" | "sign-in" | "sign-out" | "stale" | "update";

interface PgClient {
  connect: () => Promise<void>;
  end: () => Promise<void>;
  query: (text: string, values?: unknown[]) => Promise<{ rows: { id: string }[] }>;
}

function loadSeedEnv(): void {
  for (const relativePath of ["apps/api/.env.development.local", "packages/db/.env.local"]) {
    const envFile = resolve(repoRoot, relativePath);
    if (existsSync(envFile)) {
      process.loadEnvFile(envFile);
    }
  }
}

function createClient(): PgClient {
  loadSeedEnv();
  const connectionString = process.env["DATABASE_URL"];
  if (!connectionString) {
    throw new Error("DATABASE_URL is missing. Seed reads apps/api/.env.development.local.");
  }
  const requireFromDb = createRequire(resolve(repoRoot, "packages/db/package.json"));
  const { Client } = requireFromDb("pg") as {
    Client: new (config: { connectionString: string }) => PgClient;
  };
  return new Client({ connectionString });
}

async function withClient<T>(run: (client: PgClient) => Promise<T>): Promise<T> {
  const client = createClient();
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

async function userId(client: PgClient): Promise<string> {
  const found = await client.query('SELECT id FROM "user" WHERE email = $1', [E2E_USER_EMAIL]);
  const id = found.rows[0]?.id;
  if (!id) {
    throw new Error(`No user for ${E2E_USER_EMAIL}. Run the email auth setup first.`);
  }
  return id;
}

async function clearDevices(client: PgClient, ownerId: string): Promise<void> {
  await client.query("DELETE FROM bridge_devices WHERE user_id = $1", [ownerId]);
}

interface RunSeed {
  imported: number;
  startedAt: Date;
  status: string;
}

interface DeviceSeed {
  accountLabel: string | null;
  appVersion: string;
  lastSeenAt: Date;
  name: string;
  nextRunAt: Date | null;
  runs: RunSeed[];
  status: string;
}

async function insertDevice(client: PgClient, ownerId: string, seed: DeviceSeed): Promise<void> {
  const now = new Date();
  const deviceId = crypto.randomUUID();
  await client.query(
    `INSERT INTO bridge_devices (
      id, user_id, install_id, name, platform, app_version, last_seen_at, created_at, updated_at
    ) VALUES ($1, $2, $3, $4, 'macos', $5, $6, $7, $7)`,
    [deviceId, ownerId, crypto.randomUUID(), seed.name, seed.appVersion, seed.lastSeenAt, now],
  );
  await client.query(
    `INSERT INTO bridge_device_connectors (
      device_id, connector, status, account_label, next_run_at, updated_at
    ) VALUES ($1, 'linkedin', $2, $3, $4, $5)`,
    [deviceId, seed.status, seed.accountLabel, seed.nextRunAt, now],
  );
  for (const run of seed.runs) {
    await client.query(
      `INSERT INTO bridge_runs (
        id, user_id, device_id, connector, trigger, status, started_at, finished_at, imported
      ) VALUES ($1, $2, $3, 'linkedin', 'schedule', $4, $5, $5, $6)`,
      [crypto.randomUUID(), ownerId, deviceId, run.status, run.startedAt, run.imported],
    );
  }
}

function historyRuns(now: Date): RunSeed[] {
  return Array.from({ length: 21 }, (_, index) => ({
    imported: index === 20 ? 4242 : 1,
    startedAt: new Date(now.getTime() - index * 60 * 60 * 1000),
    status: "ok",
  }));
}

function linkedInComputer(input: {
  appVersion?: string;
  lastSeenAt: Date;
  name: string;
  nextRunAt: Date | null;
  runs: RunSeed[];
  status: string;
}): DeviceSeed {
  return {
    accountLabel: "Casey Quinn",
    appVersion: input.appVersion ?? "0.1.0",
    lastSeenAt: input.lastSeenAt,
    name: input.name,
    nextRunAt: input.nextRunAt,
    runs: input.runs,
    status: input.status,
  };
}

function scenarioDevices(scenario: SyncSeedScenario, now: Date): DeviceSeed[] {
  const recent = new Date(now.getTime() - 5 * 60 * 1000);
  const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const tenDaysAgo = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000);
  const finished = (startedAt: Date): RunSeed[] => [{ imported: 0, startedAt, status: "ok" }];

  switch (scenario) {
    case "empty":
      return [];
    case "ok":
      return [
        linkedInComputer({
          lastSeenAt: recent,
          name: "Oak Desk",
          nextRunAt: tomorrow,
          runs: finished(twoHoursAgo),
          status: "ok",
        }),
      ];
    case "sign-in":
      return [
        linkedInComputer({
          lastSeenAt: recent,
          name: "Pine Laptop",
          nextRunAt: null,
          runs: [],
          status: "auth_required",
        }),
      ];
    case "stale":
      return [
        linkedInComputer({
          lastSeenAt: tenDaysAgo,
          name: "Elm Tower",
          nextRunAt: null,
          runs: finished(tenDaysAgo),
          status: "ok",
        }),
      ];
    case "update":
      return [
        linkedInComputer({
          appVersion: "0.0.1",
          lastSeenAt: recent,
          name: "Ash Mini",
          nextRunAt: tomorrow,
          runs: finished(twoHoursAgo),
          status: "ok",
        }),
      ];
    case "history":
      return [
        linkedInComputer({
          lastSeenAt: recent,
          name: "Cedar Book",
          nextRunAt: tomorrow,
          runs: historyRuns(now),
          status: "ok",
        }),
      ];
    case "sign-out":
      return [
        linkedInComputer({
          lastSeenAt: recent,
          name: "Birch Air",
          nextRunAt: tomorrow,
          runs: finished(twoHoursAgo),
          status: "ok",
        }),
      ];
    default: {
      const unreachable: never = scenario;
      return unreachable;
    }
  }
}

export async function seedBridgeDevices(scenario: SyncSeedScenario): Promise<void> {
  await withClient(async (client) => {
    const ownerId = await userId(client);
    await client.query("BEGIN");
    try {
      await clearDevices(client, ownerId);
      for (const device of scenarioDevices(scenario, new Date())) {
        await insertDevice(client, ownerId, device);
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  });
}

export async function clearBridgeDevices(): Promise<void> {
  await withClient(async (client) => {
    const ownerId = await userId(client);
    await clearDevices(client, ownerId);
  });
}

export type { SyncSeedScenario };
