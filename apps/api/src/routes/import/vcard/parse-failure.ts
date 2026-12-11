import { DomainError } from "../../../domains/_shared/context.js";
import { ContactFileError } from "../../../lib/import/contact-file-error.js";
import { badRequest, internal } from "../../../lib/platform/errors/http-errors.js";

const CLIENT_ERROR_MIN_STATUS = 400;
const SERVER_ERROR_MIN_STATUS = 500;

/**
 * True when the error already carries a client-error HTTP status, as Fastify's own errors do (a
 * file over the size cap is 413, a body that is not multipart is 406). The global error handler
 * owns those, so the parse route must not rewrite them.
 */
function hasClientErrorStatus(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const { statusCode } = error as { statusCode?: unknown };
  return (
    typeof statusCode === "number" &&
    statusCode >= CLIENT_ERROR_MIN_STATUS &&
    statusCode < SERVER_ERROR_MIN_STATUS
  );
}

/**
 * Turns a failure of the contacts-file parse into the error the route throws.
 *
 * - A `ContactFileError` is a problem the user can fix. It becomes a 400 with its own catalog
 *   code, so the webapp shows the translated message for that code.
 * - A `DomainError`, or an error with a client-error status, passes through for the global error
 *   handler. It already has its own code and status.
 * - Anything else is unexpected (a database or geocoder failure, or a bug). It becomes a 500
 *   `import_vcard_failed`. The original error is the cause, so the handler logs it and reports it.
 *   Its text never reaches the response.
 */
function toParseFailure(error: unknown): unknown {
  if (error instanceof ContactFileError) {
    return badRequest(error.message, error.code, error);
  }
  if (error instanceof DomainError || hasClientErrorStatus(error)) {
    return error;
  }
  return internal("import_vcard_failed", error);
}

export { toParseFailure };
