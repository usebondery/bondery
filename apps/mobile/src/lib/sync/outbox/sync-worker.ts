import { isApiError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import { readJson, requestSource } from "@bondery/helpers/boundary";
import { API_ROUTES } from "@bondery/helpers/globals/paths";
import {
  type SyncMutation,
  type SyncPushResponse,
  type SyncTableKey,
  syncPushResponseSchema,
} from "@bondery/schemas/sync";
import { mobileFetch } from "../../api/transport";
import { endLocalSession, readLocalAccessToken } from "../../auth/local-session";
import { logLocalSessionMissing } from "../../auth/session";
import { API_URL } from "../../config";
import { syncRequestHeaders } from "../constants";
import { getSyncMutationTables } from "../mutation-tables";
import { applyPushResultToLocal } from "../mutations/apply-push-result";
import { notifySyncSubscribers, pullOnce } from "../pull-manager";
import { type PullSessionGeneration, syncSessionGuard } from "../pull-session-guard";
import { sanitizePushMutation } from "../sanitize-push-mutation";
import { logSyncPushError, logSyncPushRequest, logSyncPushResponse } from "../sync-logger";
import {
  ensureDeviceId,
  listPendingMutations,
  markMutationApplied,
  markMutationConflict,
  markMutationRejected,
  setLastServerSequence,
} from "./pending-mutations";
import { errorFromSyncPushHttp, errorFromSyncPushRejected } from "./sync-displayed-error";

/** A pushed delete can run for 60 s on the server. A timed-out push stays pending and is sent again. */
const PUSH_TIMEOUT_MS = 90_000;

let drainScheduledGeneration: PullSessionGeneration | null = null;
let draining = false;

function tryBeginDrain(): boolean {
  if (draining) {
    return false;
  }

  draining = true;
  return true;
}

type SyncErrorListener = (error: unknown) => void;
const errorListeners = new Set<SyncErrorListener>();

function subscribeSyncErrors(listener: SyncErrorListener): () => void {
  errorListeners.add(listener);
  return () => errorListeners.delete(listener);
}

function notifySyncError(error: unknown): void {
  for (const listener of errorListeners) {
    listener(error);
  }
}

function logDisplayedSyncError(error: unknown, extra: Record<string, unknown>): void {
  if (isApiError(error)) {
    logSyncPushError(error.developerMessage, { ...extra, code: error.code });
    return;
  }

  logSyncPushError(String(error), extra);
}

async function getBearerToken(): Promise<string | null> {
  return readLocalAccessToken();
}

async function isCurrentDrainSession(
  generation: PullSessionGeneration,
  accessToken: string,
): Promise<boolean> {
  if (!syncSessionGuard.isCurrent(generation)) {
    return false;
  }
  const currentToken = await getBearerToken();
  return syncSessionGuard.isCurrentSession(generation, accessToken, currentToken);
}

async function runDrainPendingMutations(generation: PullSessionGeneration): Promise<void> {
  if (!tryBeginDrain()) {
    return;
  }

  try {
    const token = await getBearerToken();
    if (!token) {
      logLocalSessionMissing();
      return;
    }
    if (!(await isCurrentDrainSession(generation, token))) {
      return;
    }

    const deviceId = await ensureDeviceId();
    const pending = listPendingMutations();
    if (pending.length === 0) {
      return;
    }

    const mutations: SyncMutation[] = [];
    for (const mutation of pending) {
      const sanitized = sanitizePushMutation(mutation);
      if (sanitized) {
        mutations.push(sanitized);
        continue;
      }

      logSyncPushError("dropping invalid pending mutation", {
        mutationId: mutation.id,
        type: mutation.type,
      });
      markMutationRejected(
        mutation.id,
        "Invalid local sync payload (id or timestamp). Retry the change.",
      );
    }

    if (mutations.length === 0) {
      return;
    }

    logSyncPushRequest(deviceId, mutations);

    let response: Response;
    try {
      response = await mobileFetch(
        `${API_URL}${API_ROUTES.SYNC_PUSH}`,
        {
          body: JSON.stringify({ deviceId, mutations }),
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            ...syncRequestHeaders(),
          },
          method: "POST",
        },
        { timeoutMs: PUSH_TIMEOUT_MS },
      );
    } catch (error) {
      if (!(await isCurrentDrainSession(generation, token))) {
        return;
      }
      logDisplayedSyncError(error, { status: "transport" });
      notifySyncError(error);
      return;
    }

    if (!(await isCurrentDrainSession(generation, token))) {
      return;
    }

    if (response.status === 401) {
      await endLocalSession({ reason: "session_expired" });
      return;
    }

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      if (!(await isCurrentDrainSession(generation, token))) {
        return;
      }
      const error = errorFromSyncPushHttp(response.status, text);
      logSyncPushResponse(response.status, null, text);
      logDisplayedSyncError(error, { status: response.status });
      notifySyncError(error);
      return;
    }

    let payload: SyncPushResponse;
    try {
      payload = await readJson(
        response,
        syncPushResponseSchema,
        requestSource(API_ROUTES.SYNC_PUSH, "POST"),
      );
    } catch (error) {
      // The mutations stay pending. A repeated push is safe, because the API knows each id.
      if (await isCurrentDrainSession(generation, token)) {
        logDisplayedSyncError(error, { status: response.status });
        notifySyncError(error);
      }
      return;
    }
    if (!(await isCurrentDrainSession(generation, token))) {
      return;
    }
    logSyncPushResponse(response.status, payload);
    const mutationById = new Map(pending.map((mutation) => [mutation.id, mutation]));
    const changedTables = new Set<SyncTableKey>();

    for (const result of payload.results) {
      if (result.status === "applied" || result.status === "duplicate") {
        applyPushResultToLocal(result);
        markMutationApplied(result.id);
        const mutation = mutationById.get(result.id);
        if (mutation) {
          for (const table of getSyncMutationTables(mutation.type)) {
            changedTables.add(table);
          }
        }
      } else if (result.status === "rejected") {
        markMutationRejected(result.id, result.error);
        const rejectedError = errorFromSyncPushRejected(result);
        logDisplayedSyncError(rejectedError, { mutationId: result.id, status: "rejected" });
        notifySyncError(rejectedError);
        try {
          await pullOnce(undefined, "manual", generation);
        } catch {
          // Server reconciliation will retry on next foreground pull.
        }
        if (!(await isCurrentDrainSession(generation, token))) {
          return;
        }
      } else if (result.status === "conflict") {
        applyPushResultToLocal(result);
        markMutationConflict(result.id);
        const mutation = mutationById.get(result.id);
        if (mutation) {
          for (const table of getSyncMutationTables(mutation.type)) {
            changedTables.add(table);
          }
        }
        logSyncPushError("mutation conflict", { mutationId: result.id, status: "conflict" });
      }
    }

    if (!(await isCurrentDrainSession(generation, token))) {
      return;
    }
    setLastServerSequence(payload.nextServerSequence);
    notifySyncSubscribers(Array.from(changedTables));
  } finally {
    draining = false;
  }
}

function drainPendingMutations(
  generation: PullSessionGeneration | null = syncSessionGuard.capture(),
): Promise<void> {
  return syncSessionGuard.runIfCurrent(generation, runDrainPendingMutations) ?? Promise.resolve();
}

function scheduleSyncDrain(): void {
  const generation = syncSessionGuard.capture();
  if (generation === null || drainScheduledGeneration === generation) {
    return;
  }
  drainScheduledGeneration = generation;

  queueMicrotask(() => {
    if (drainScheduledGeneration === generation) {
      drainScheduledGeneration = null;
    }
    detachPromise(drainPendingMutations(generation));
  });
}

async function pushSync(): Promise<void> {
  await drainPendingMutations();
}

export { drainPendingMutations, pushSync, scheduleSyncDrain, subscribeSyncErrors };
