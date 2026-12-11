import type { VCardPreparedContact } from "@bondery/schemas";
import { ContactFileError } from "../../../lib/import/contact-file-error.js";
import {
  assertWithinRowLimit,
  isOutlookCsv,
  parseOutlookCsv,
} from "../../../lib/import/outlook-csv/index.js";
import type { DecodedUpload, UploadContext, UploadReader, UploadReading } from "./reading.js";

/**
 * Reads one file. A file problem keeps its code and gains the file name. Any other error is a bug
 * and passes through untouched, so the route reports it as a server error.
 */
function parseFile(file: DecodedUpload, defaultCountry: string | null): VCardPreparedContact[] {
  try {
    return parseOutlookCsv(file.text, defaultCountry);
  } catch (error) {
    if (error instanceof ContactFileError) {
      throw new ContactFileError(`Failed to parse ${file.fileName}: ${error.message}`, {
        cause: error,
        code: error.code,
      });
    }
    throw error;
  }
}

/**
 * Reads decoded Outlook CSV files. A CSV carries no vCard version or encoding, so the dialect is
 * empty. The source is always Outlook, because the reader accepts nothing else.
 *
 * The row limit counts the whole request, so several small files cannot get past it. The check
 * runs after each file, so the work stays bounded by the limit plus one file.
 *
 * @throws ContactFileError when a file is malformed (`import_file_invalid`), is not an Outlook
 *   contacts CSV (`import_csv_unrecognized`), or the request holds too many rows
 *   (`import_row_limit_exceeded`).
 */
function readOutlookCsvFiles(files: DecodedUpload[], context: UploadContext): UploadReading {
  const contacts: VCardPreparedContact[] = [];
  for (const file of files) {
    contacts.push(...parseFile(file, context.defaultCountry));
    assertWithinRowLimit(contacts.length, "request");
  }

  return {
    contacts,
    detectedSource: "outlook",
    dialect: { encoding: null, version: null },
  };
}

/**
 * The Outlook CSV reader. It claims a file whose header row is an Outlook one. A `.csv` name
 * without that header still reaches this reader, so the user gets its "not an Outlook contacts
 * export" message.
 */
const outlookCsvReader: UploadReader = {
  claims: (file) => isOutlookCsv(file.text),
  extensions: [".csv"],
  kind: "outlook-csv",
  label: "Outlook CSV",
  read: readOutlookCsvFiles,
};

export { outlookCsvReader };
