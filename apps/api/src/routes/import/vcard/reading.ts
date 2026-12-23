import type { VCardDialect, VCardPreparedContact, VCardSourceId } from "@bondery/schemas";

/** What a reader returns for one upload, before address enrichment. */
interface UploadReading {
  contacts: VCardPreparedContact[];
  detectedSource: VCardSourceId | null;
  dialect: VCardDialect;
}

/** What a reader knows about the request besides the files. */
interface UploadContext {
  /** ISO country that splits national phone numbers, or `null` when the user has none. */
  defaultCountry: string | null;
  /**
   * The source the user picked in the app, or `null` when the request names none. It is a hint
   * for a format that cannot be told from its content (Seznam). A reader that does not need it
   * ignores it, and no reader auto-detects a source from it.
   */
  source: VCardSourceId | null;
}

/** One decoded upload file: its text and the name the user gave it. */
interface DecodedUpload {
  fileName: string;
  text: string;
}

/**
 * One file format the contacts-file import can read. To support a new format, write a reader and
 * add it to the list in `readers.ts`. The dispatcher in `parser.ts` does not change.
 */
interface UploadReader {
  /**
   * True when the decoded content is this format. It looks at the content only, never the file
   * name, because a file can carry any name.
   */
  claims: (file: DecodedUpload) => boolean;
  /** Lowercase file name endings with the dot, for example `.csv`. A tie-break, never proof. */
  extensions: readonly string[];
  /** Stable id of the format, for example `vcard`. Two readers must not share one. */
  kind: string;
  /** Name of the format in messages to the user, for example `vCard`. */
  label: string;
  /**
   * Reads files that all belong to this reader. Returns the source and dialect it detects itself.
   *
   * @throws ContactFileError when a file is not valid for this format. Any other error is a bug.
   */
  read: (files: DecodedUpload[], context: UploadContext) => UploadReading;
}

export type { DecodedUpload, UploadContext, UploadReader, UploadReading };
