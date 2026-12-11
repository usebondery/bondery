import { decodeContactFileBytes, legacyCharsetForCountry } from "@bondery/helpers/contact-file";
import type { VCardPreparedContact, VCardSourceId } from "@bondery/schemas";
import type { UploadFile } from "../../../lib/data/select-fragments.js";
import { ContactFileError } from "../../../lib/import/contact-file-error.js";
import { enrichPreparedAddresses } from "../../../lib/import/enrich-addresses.js";
import { UPLOAD_READERS } from "./readers.js";
import type { DecodedUpload, UploadContext, UploadReader, UploadReading } from "./reading.js";

/** Reads uploaded files into contacts, source and dialect, before address enrichment. */
interface UploadDispatcher {
  read: (files: UploadFile[], context: UploadContext) => UploadReading;
}

function matchesExtension(reader: UploadReader, fileName: string): boolean {
  const name = fileName.toLowerCase();
  return reader.extensions.some((extension) => name.endsWith(extension));
}

/**
 * Creates a dispatcher over a list of readers. The first reader is the fallback.
 *
 * A request holds one kind of file. Each file picks its reader in this order, and the content
 * always wins over the file name:
 * 1. The first reader whose `claims` is true for the decoded content.
 * 2. The first reader whose `extensions` match the file name, so the error comes from the reader
 *    that knows the format.
 * 3. The fallback reader.
 *
 * Readers decide the detected source and dialect. The dispatcher only routes.
 */
function createUploadDispatcher(
  readers: readonly [UploadReader, ...UploadReader[]],
): UploadDispatcher {
  const [fallback] = readers;

  function pickReader(file: DecodedUpload): UploadReader {
    return (
      readers.find((reader) => reader.claims(file)) ??
      readers.find((reader) => matchesExtension(reader, file.fileName)) ??
      fallback
    );
  }

  return {
    /**
     * Decodes the bytes and reads them with the one reader the files need.
     *
     * A CSV has no `CHARSET=`, so a file that is not UTF-8 is read in the code page that PCs in the
     * user's country use for ANSI text. A vCard that names its charset ignores that guess.
     * The context also carries the source the user picked, which the chosen reader may use.
     *
     * @throws ContactFileError `import_file_invalid` when no file is uploaded,
     *   `import_file_kinds_mixed` when the kinds are mixed, and the reader's own code when a file
     *   cannot be read.
     */
    read(files, context) {
      if (files.length === 0) {
        throw new ContactFileError("No files uploaded", { code: "import_file_invalid" });
      }

      const fallbackCharset = legacyCharsetForCountry(context.defaultCountry);
      const decoded = files.map((file) => ({
        fileName: file.fileName,
        text: decodeContactFileBytes(file.content, { fallbackCharset }).text,
      }));

      const used = new Set(decoded.map(pickReader));
      const [reader] = used;
      if (reader === undefined || used.size > 1) {
        const labels = Array.from(used, (value) => value.label).join(" and ");
        throw new ContactFileError(
          `Upload one kind of file at a time. This upload holds ${labels} files. Send each kind in a separate import.`,
          { code: "import_file_kinds_mixed" },
        );
      }
      return reader.read(decoded, context);
    },
  };
}

const uploadDispatcher = createUploadDispatcher(UPLOAD_READERS);

/**
 * Parses uploaded contact files, validates addresses via geocoding, and returns normalized
 * contacts ready for preview and import.
 *
 * A request holds one kind of file, for example vCard (`.vcf`) files or Outlook contacts CSV
 * files. The kind comes from the decoded content, and the bytes are decoded by their own charset,
 * so a classic Outlook vCard in windows-1250 keeps its letters.
 *
 * Each vCard file may contain one or more entries. Invalid entries (missing first+last name)
 * are flagged but still included so the user can see them in the preview.
 *
 * Address validation runs during parse so the commit step becomes a pure DB insert:
 *  - Addresses where the street geocodes successfully are marked "valid" (city-level
 *    coordinates + confirmed street).
 *  - Addresses without a street, or whose street cannot be confirmed by the geocoder,
 *    are marked "unverifiable" and imported with city-level coordinates (or none).
 *  - No addresses are silently dropped — geocoder coverage gaps should not prevent import.
 *
 * @param files Uploaded file buffers.
 * @param defaultCountry ISO country used to split national phone numbers.
 * @param source The source the user picked in the app, when the request names one. It is a hint
 *   for a format with no marker in its content, such as Seznam. It never changes the detected source.
 * @returns Prepared contacts plus the detected source and dialect.
 * @throws ContactFileError when no file is uploaded, the kinds are mixed, or a file cannot be
 *   read. Any other error is unexpected.
 */
export async function parseVCardUploadResult(
  files: UploadFile[],
  defaultCountry: string | null = null,
  source: VCardSourceId | null = null,
): Promise<UploadReading> {
  const reading = uploadDispatcher.read(files, { defaultCountry, source });
  await enrichPreparedAddresses(reading.contacts);

  return reading;
}

/** Parses uploaded contact files and returns prepared contacts for the import preview. */
export async function parseVCardUpload(
  files: UploadFile[],
  defaultCountry: string | null = null,
): Promise<VCardPreparedContact[]> {
  const { contacts } = await parseVCardUploadResult(files, defaultCountry);
  return contacts;
}

export { createUploadDispatcher };
