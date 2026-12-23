import { CARDDAV_LIMITS } from "@bondery/schemas";
import type { FastifyRequest } from "fastify";
import { reconcileAddressBook } from "../../lib/carddav/reconcile.js";
import { type DavResource, resolveDavResource } from "../../lib/dav/paths.js";

type DavDevice = NonNullable<FastifyRequest["davDevice"]>;

interface DavRequestContext {
  device: DavDevice;
  /** Email of the signed-in user, the display name of the principal. */
  email: string;
  /** Null when the path is unknown or names another user. Answer 404 for both. */
  resource: DavResource | null;
}

/**
 * The verified device and the resource its path names. The DAV shell sets `davDevice` before any
 * handler runs, so a missing device is a wiring bug and not a client error.
 */
function readRequestContext(request: FastifyRequest): DavRequestContext {
  const { davDevice } = request;
  if (!davDevice) {
    throw new Error("CardDAV handler reached without a verified device");
  }
  const pathname = request.url.split("?")[0] ?? "";
  return {
    device: davDevice,
    email: request.authUser?.email ?? "",
    resource: resolveDavResource(pathname, davDevice.userId),
  };
}

/**
 * Folds pending contact changes into the address book before it is read. A chunk bounds the work
 * per request. `done: false` is fine: the caller serves the last committed state.
 */
async function reconcileForRequest(userId: string): Promise<{ done: boolean }> {
  const { done } = await reconcileAddressBook(userId, {
    maxPersons: CARDDAV_LIMITS.reconcileChunkSize,
  });
  return { done };
}

export type { DavDevice, DavRequestContext };
export { readRequestContext, reconcileForRequest };
