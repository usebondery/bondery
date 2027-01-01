import { detachPromise } from "@bondery/helpers/async";
import { BoundaryDataError } from "@bondery/helpers/boundary";
import { API_ROUTES } from "@bondery/helpers/globals/paths";
import {
  type SyncTableKey,
  syncBootstrapResponseSchema,
  syncPullResponseSchema,
} from "@bondery/schemas/sync";
import { endLocalSession } from "../auth/local-session";
import { classifyTransportFailure, logLocalSessionMissing } from "../auth/session";
import { flushAvatarFileJobs } from "./avatar-files";
import { getSyncDatabase } from "./db";
import { applyBootstrapTables, applySyncBatches } from "./materializer";
import {
  getBootstrapCompleted,
  getLastServerSequence,
  setBootstrapCompleted,
  setLastServerSequence,
} from "./outbox/pending-mutations";
import {
  decidePullLoopFailure,
  type PullLoopFailureAction,
  shouldEnterPullLoopAfterBootstrap,
} from "./pull-auth";
import { delay, isCurrentPullSession, syncFetch } from "./pull-fetch";
import { type PullSessionGeneration, syncSessionGuard } from "./pull-session-guard";
import {
  LONG_POLL_WAIT_MS,
  PULL_RETRY_DELAY_MS,
  SAFETY_PULL_INTERVAL_MS,
  type SyncPullMode,
  type SyncPullReason,
  type SyncSubscriber,
} from "./pull-types";
import { shouldSchedulePullOnWake } from "./pull-wake";
import { refreshSqliteViews } from "./refresh-sqlite-views";
import { logSyncPullError, logSyncPullResponse } from "./sync-logger";

const subscribers = new Set<SyncSubscriber>();
let pullAbort: AbortController | null = null;
let pullLoopPromise: Promise<void> | null = null;
let pullMode: SyncPullMode = "long_poll";
let safetyTimer: ReturnType<typeof setInterval> | null = null;

let pullInFlight: Promise<boolean> | null = null;
let pullPending = false;
let wakeDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let lifecycleRequest = 0;

function subscribeSyncUpdates(listener: SyncSubscriber): () => void {
  subscribers.add(listener);
  return () => subscribers.delete(listener);
}

function notifySyncSubscribers(tables: readonly SyncTableKey[]): void {
  refreshSqliteViews(tables);
  for (const listener of subscribers) {
    listener(tables);
  }
}

function getHasInitialSyncSnapshot(): boolean {
  try {
    return getBootstrapCompleted();
  } catch {
    return false;
  }
}

function resetInitialSyncSnapshot(): void {
  try {
    setBootstrapCompleted(false);
  } catch {
    // Database may not be open during early logout.
  }
}

function setSyncPullMode(mode: SyncPullMode): void {
  if (pullMode === mode) {
    return;
  }
  pullMode = mode;

  if (mode === "websocket_wake") {
    startSafetyTimer();
  } else {
    stopSafetyTimer();
    if (pullAbort && !pullAbort.signal.aborted && !pullLoopPromise) {
      startPullLoop();
    }
  }
}

function onSyncWakeEvent(input: {
  serverSequence: number;
  sourceDeviceId?: string;
  myDeviceId?: string;
}): void {
  if (
    !shouldSchedulePullOnWake({
      lastServerSequence: getLastServerSequence(),
      myDeviceId: input.myDeviceId,
      serverSequence: input.serverSequence,
      sourceDeviceId: input.sourceDeviceId,
    })
  ) {
    return;
  }

  if (wakeDebounceTimer) {
    clearTimeout(wakeDebounceTimer);
  }

  wakeDebounceTimer = setTimeout(() => {
    wakeDebounceTimer = null;
    detachPromise(schedulePull({ reason: "wake" }));
  }, 50);
}

function onSyncWakeReconnect(): void {
  detachPromise(schedulePull({ reason: "reconnect" }));
}

function schedulePull(input: { reason: SyncPullReason }): Promise<boolean> {
  const generation = syncSessionGuard.capture();
  if (generation === null) {
    return Promise.resolve(false);
  }

  if (pullInFlight !== null) {
    pullPending = true;
    return pullInFlight;
  }

  pullInFlight = pullOnce(pullAbort?.signal, input.reason, generation).finally(() => {
    pullInFlight = null;
    if (pullPending && syncSessionGuard.isCurrent(generation)) {
      pullPending = false;
      detachPromise(schedulePull({ reason: input.reason }));
    }
  });

  return pullInFlight;
}

async function runBootstrapSync(
  signal: AbortSignal | undefined,
  generation: PullSessionGeneration,
): Promise<boolean> {
  const response = await syncFetch(
    API_ROUTES.SYNC_BOOTSTRAP,
    syncBootstrapResponseSchema,
    generation,
    signal,
  );
  if (!response || !(await isCurrentPullSession(response.session))) {
    return false;
  }
  const { payload } = response;
  getSyncDatabase();
  const result = applyBootstrapTables(payload.tables);
  setLastServerSequence(payload.nextServerSequence);
  setBootstrapCompleted(true);
  notifySyncSubscribers(result.tables);
  const filesChanged = await flushAvatarFileJobs();
  if (!(await isCurrentPullSession(response.session))) {
    return false;
  }
  if (filesChanged) {
    notifySyncSubscribers(["people"]);
  }
  return true;
}

function bootstrapSync(
  signal?: AbortSignal,
  generation: PullSessionGeneration | null = syncSessionGuard.capture(),
): Promise<boolean> {
  return (
    syncSessionGuard.runIfCurrent(generation, (activeGeneration) =>
      runBootstrapSync(signal, activeGeneration),
    ) ?? Promise.resolve(false)
  );
}

async function runPullOnce(
  signal: AbortSignal | undefined,
  reason: SyncPullReason,
  generation: PullSessionGeneration,
): Promise<boolean> {
  if (!getHasInitialSyncSnapshot()) {
    return bootstrapSync(signal, generation);
  }

  const since = getLastServerSequence();
  const waitMs = pullMode === "long_poll" ? LONG_POLL_WAIT_MS : 0;

  const query = new URLSearchParams({
    limit: "100",
    since: String(since),
    waitMs: String(waitMs),
  });

  const response = await syncFetch(
    `${API_ROUTES.SYNC_PULL}?${query.toString()}`,
    syncPullResponseSchema,
    generation,
    signal,
  );
  if (!response || !(await isCurrentPullSession(response.session))) {
    return false;
  }
  const { payload } = response;

  logSyncPullResponse(payload.batches.length, payload.nextServerSequence, reason);

  if (payload.requiresBootstrap) {
    return bootstrapSync(signal, generation);
  }

  if (payload.batches.length === 0) {
    if (payload.nextServerSequence > since) {
      setLastServerSequence(payload.nextServerSequence);
    }
    return false;
  }

  getSyncDatabase();
  const result = applySyncBatches(payload.batches);
  setLastServerSequence(payload.nextServerSequence);
  setBootstrapCompleted(true);
  notifySyncSubscribers(result.tables);
  const filesChanged = await flushAvatarFileJobs();
  if (!(await isCurrentPullSession(response.session))) {
    return false;
  }
  if (filesChanged) {
    notifySyncSubscribers(["people"]);
  }
  return true;
}

function pullOnce(
  signal?: AbortSignal,
  reason: SyncPullReason = "manual",
  generation: PullSessionGeneration | null = syncSessionGuard.capture(),
): Promise<boolean> {
  return (
    syncSessionGuard.runIfCurrent(generation, (activeGeneration) =>
      runPullOnce(signal, reason, activeGeneration),
    ) ?? Promise.resolve(false)
  );
}

/** True while abort is clear, the session is current, and `pullMode` is `"long_poll"`. */
function isLongPollLoopActive(signal: AbortSignal, generation: PullSessionGeneration): boolean {
  return !signal.aborted && syncSessionGuard.isCurrent(generation) && pullMode === "long_poll";
}

/** A stopped pull shows nothing on the screen, so the log must name the cause. */
function logStoppedPull(error: unknown): void {
  if (classifyTransportFailure(error) === "missing_local_session") {
    logLocalSessionMissing();
  } else if (error instanceof BoundaryDataError) {
    logSyncPullError(error);
  }
}

async function pullLoop(
  controller: AbortController,
  generation: PullSessionGeneration,
): Promise<void> {
  const { signal } = controller;

  while (isLongPollLoopActive(signal, generation)) {
    try {
      await pullOnce(signal, "long_poll", generation);
    } catch (error) {
      if (signal.aborted || !syncSessionGuard.isCurrent(generation)) {
        break;
      }

      const action = decidePullLoopFailure(error);
      if (action === "sign_out") {
        await endLocalSession({ reason: "session_expired" });
        break;
      }

      if (action === "stop") {
        logStoppedPull(error);
        break;
      }

      logSyncPullError(error);
      await delay(PULL_RETRY_DELAY_MS, signal);
    }
  }
}

function startPullLoop(
  generation: PullSessionGeneration | null = syncSessionGuard.capture(),
): void {
  if (pullLoopPromise) {
    return;
  }
  const controller = pullAbort;
  if (!controller || !syncSessionGuard.isCurrent(generation)) {
    return;
  }
  const operation = pullLoop(controller, generation).finally(() => {
    if (pullLoopPromise === operation) {
      pullLoopPromise = null;
    }
  });
  pullLoopPromise = operation;
}

function startSafetyTimer(): void {
  stopSafetyTimer();
  safetyTimer = setInterval(() => {
    detachPromise(schedulePull({ reason: "safety" }));
  }, SAFETY_PULL_INTERVAL_MS);
}

function stopSafetyTimer(): void {
  if (safetyTimer) {
    clearInterval(safetyTimer);
    safetyTimer = null;
  }
}

async function startPullSync(): Promise<void> {
  lifecycleRequest += 1;
  const request = lifecycleRequest;
  await stopPullRuntime();
  if (request !== lifecycleRequest) {
    return;
  }

  pullAbort = new AbortController();
  const { signal } = pullAbort;
  const generation = syncSessionGuard.activate();
  getSyncDatabase();

  let bootstrapFailure: PullLoopFailureAction | null = null;

  if (!getHasInitialSyncSnapshot()) {
    try {
      await bootstrapSync(signal, generation);
    } catch (error) {
      if (signal.aborted || !syncSessionGuard.isCurrent(generation)) {
        return;
      }

      bootstrapFailure = decidePullLoopFailure(error);
      if (bootstrapFailure === "sign_out") {
        await endLocalSession({ reason: "session_expired" });
      } else if (bootstrapFailure === "stop") {
        logStoppedPull(error);
      } else {
        logSyncPullError(error);
      }
    }
  }

  if (
    signal.aborted ||
    !syncSessionGuard.isCurrent(generation) ||
    !shouldEnterPullLoopAfterBootstrap(bootstrapFailure)
  ) {
    return;
  }

  if (pullMode === "long_poll") {
    startPullLoop(generation);
  } else {
    startSafetyTimer();
  }
}

async function stopPullSync(): Promise<void> {
  lifecycleRequest += 1;
  await stopPullRuntime();
}

async function stopPullRuntime(): Promise<void> {
  const controller = pullAbort;
  const inFlight = pullInFlight;
  const loop = pullLoopPromise;
  pullPending = false;
  const trackedOperations = syncSessionGuard.deactivateAndWait();
  controller?.abort();
  stopSafetyTimer();
  if (wakeDebounceTimer) {
    clearTimeout(wakeDebounceTimer);
    wakeDebounceTimer = null;
  }

  await Promise.allSettled([
    trackedOperations,
    ...(inFlight !== null ? [inFlight] : []),
    ...(loop ? [loop] : []),
  ]);

  if (pullAbort === controller) {
    pullAbort = null;
  }
}

function resumePullSync(): void {
  detachPromise(startPullSync());
}

export type { SyncPullReason } from "./pull-types";
export {
  bootstrapSync,
  getHasInitialSyncSnapshot,
  notifySyncSubscribers,
  onSyncWakeEvent,
  onSyncWakeReconnect,
  pullOnce,
  resetInitialSyncSnapshot,
  resumePullSync as resumeAllShapeSync,
  resumePullSync,
  schedulePull,
  setSyncPullMode,
  startPullSync as startAllShapeSync,
  startPullSync,
  stopPullSync as stopAllShapeSync,
  stopPullSync,
  subscribeSyncUpdates,
};
