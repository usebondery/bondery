import type { AppFastifyInstance } from "../platform/fastify-types.js";

/** Cap for a body this parser drops. XML and vCard bodies have their own parsers and caps. */
const DISCARDED_BODY_LIMIT_BYTES = 65_536;

/**
 * Accepts any content type that has no parser of its own and drops the body, so a request with
 * an unexpected type reaches its handler. Without it, Fastify answers 415 before the handler
 * runs, which hides the real answer (the redirect, or 501 behind the shell). Scope this to the DAV plugins: it must not apply to the REST routes.
 */
export function registerDiscardBodyParser(fastify: AppFastifyInstance): void {
  fastify.addContentTypeParser(
    "*",
    { bodyLimit: DISCARDED_BODY_LIMIT_BYTES, parseAs: "buffer" },
    (_request, _body, done) => {
      done(null, undefined);
    },
  );
}
