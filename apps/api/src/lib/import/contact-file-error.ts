import type { ApiErrorCode } from "@bondery/schemas/errors";

/**
 * Catalog codes for a contacts file that the user can fix and upload again. Each one has a docs
 * page and a translated message in every locale. `Extract` makes the build fail when a code
 * leaves the catalog.
 */
type ContactFileErrorCode = Extract<
  ApiErrorCode,
  | "import_csv_unrecognized"
  | "import_file_invalid"
  | "import_file_kinds_mixed"
  | "import_row_limit_exceeded"
>;

interface ContactFileErrorOptions {
  /** The error that caused this one, when there is one. */
  cause?: unknown;
  code: ContactFileErrorCode;
}

/**
 * A problem in the uploaded contacts file, or in how the upload was made. The user can fix it, so
 * the parse route answers with HTTP 400 and `code`. Readers throw this error. They never throw it
 * for a bug or an outage: those stay plain errors and become a 500.
 *
 * The `message` is English text for logs and API clients. Product UI shows the translation of
 * `code`, never `message`.
 *
 * Pass the code as a string literal in the options of each throw. The catalog generator
 * (`apps/api/scripts/generate-api-error-catalog.ts`) reads the codes from those calls.
 */
class ContactFileError extends Error {
  readonly code: ContactFileErrorCode;

  constructor(message: string, { cause, code }: ContactFileErrorOptions) {
    super(message, { cause });
    this.name = "ContactFileError";
    this.code = code;
  }
}

export type { ContactFileErrorCode, ContactFileErrorOptions };
export { ContactFileError };
