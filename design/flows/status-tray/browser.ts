/** The parts of a browser page that the managers expect. A scene has no server and no extension. */
const NEWER_EXTENSION = { extension: { latestVersion: "2.0.0", minVersion: "1.0.0" } };

Object.assign(window, { process: { env: {} } });
// A browser has `randomUUID` only on an HTTPS page, and a scene has no address.
Object.assign(crypto, { randomUUID: () => "00000000-0000-4000-8000-000000000000" });

window.fetch = (input: RequestInfo | URL) => {
  const url = input instanceof Request ? input.url : String(input);
  return url.includes("extension/manifest")
    ? Promise.resolve(Response.json(NEWER_EXTENSION))
    : Promise.withResolvers<Response>().promise;
};

/** Answers the ping of `detectBonderyChromeExtension`, as an old extension does. */
window.postMessage = (message: { requestId?: string; type?: string }) => {
  if (message.type === "BONDERY_EXTENSION_PING") {
    window.dispatchEvent(
      new MessageEvent("message", {
        data: { requestId: message.requestId, type: "BONDERY_EXTENSION_PONG", version: "1.0.0" },
        origin: window.location.origin,
        source: window,
      }),
    );
  }
};
