import { outlookCsvReader } from "./outlook-csv-reader.js";
import type { UploadReader } from "./reading.js";
import { vCardReader } from "./vcard-reader.js";

/**
 * Every file format the contacts-file import reads. To add a format, write a reader and list it
 * here. The first reader is the fallback for a file that no reader claims and no extension
 * matches, so it must be the vCard reader.
 */
const UPLOAD_READERS: readonly [UploadReader, ...UploadReader[]] = [vCardReader, outlookCsvReader];

export { UPLOAD_READERS };
