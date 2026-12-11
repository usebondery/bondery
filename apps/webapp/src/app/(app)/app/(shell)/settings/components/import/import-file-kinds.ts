import { IMPORT_SOURCES, type ImportFileKind, type ImportSourceUi } from "./import-sources";

/**
 * Dropzone MIME map per file kind. Browsers report a CSV as `text/csv`, as an Excel type, or as
 * a generic binary, depending on the operating system. The extension is what the dropzone
 * checks against.
 */
const ACCEPT_BY_FILE_KIND: Record<ImportFileKind, Record<string, string[]>> = {
  csv: {
    "application/octet-stream": [".csv"],
    "application/vnd.ms-excel": [".csv"],
    "text/csv": [".csv"],
  },
  vcf: {
    "application/octet-stream": [".vcf"],
    "text/directory": [".vcf"],
    "text/vcard": [".vcf"],
    "text/x-vcard": [".vcf"],
  },
};

/** Builds the dropzone `accept` map for a list of file kinds. */
function acceptForFileKinds(fileKinds: readonly ImportFileKind[]): Record<string, string[]> {
  const accept: Record<string, string[]> = {};
  for (const kind of fileKinds) {
    for (const [mimeType, extensions] of Object.entries(ACCEPT_BY_FILE_KIND[kind])) {
      accept[mimeType] = [...(accept[mimeType] ?? []), ...extensions];
    }
  }
  return accept;
}

/** The distinct file kinds that `sources` export, in the order they first appear. */
function fileKindsOfSources(
  sources: readonly Pick<ImportSourceUi, "fileKinds">[],
): ImportFileKind[] {
  return [...new Set(sources.flatMap((source) => source.fileKinds))];
}

/**
 * Every file kind that any source exports. The API reads a file by its content and reports the
 * app it came from, so the dropzone takes all of these on every tile. The tile only decides the
 * wording and the export steps. Adding a source with a new file kind widens this list with no
 * other change.
 */
const ALL_IMPORT_FILE_KINDS: readonly ImportFileKind[] = fileKindsOfSources(IMPORT_SOURCES);

/** The dropzone `accept` map for the import modal: the union over all sources. */
const ALL_IMPORT_ACCEPT: Record<string, string[]> = acceptForFileKinds(ALL_IMPORT_FILE_KINDS);

export { ALL_IMPORT_ACCEPT, ALL_IMPORT_FILE_KINDS, acceptForFileKinds, fileKindsOfSources };
