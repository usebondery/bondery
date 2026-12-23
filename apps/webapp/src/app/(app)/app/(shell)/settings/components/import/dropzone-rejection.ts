import type { FileRejection } from "@mantine/dropzone";

/** Why the dropzone refused a drop. */
type DropzoneRejectionReason = "file-too-large" | "invalid-file-type" | "too-many-files";

/**
 * Error codes of react-dropzone (`ErrorCode`). The dropzone package does not export them for a
 * consumer that depends only on `@mantine/dropzone`, so they are named here.
 */
const FILE_TOO_LARGE_CODE = "file-too-large";
const TOO_MANY_FILES_CODE = "too-many-files";

/**
 * Picks the reason to show for a refused drop.
 *
 * react-dropzone refuses every file of a drop that holds more files than `maxFiles` and gives each
 * one a `too-many-files` error, whatever else is wrong with it. That error comes first, because
 * the user must drop one file before the other problems matter. A file over `maxSize` comes next.
 * Any other refusal is a file of a type the dropzone does not accept.
 */
function dropzoneRejectionReason(
  rejections: readonly Pick<FileRejection, "errors">[],
): DropzoneRejectionReason {
  const codes = new Set(
    rejections.flatMap((rejection) => rejection.errors.map(({ code }) => code)),
  );
  if (codes.has(TOO_MANY_FILES_CODE)) {
    return "too-many-files";
  }
  if (codes.has(FILE_TOO_LARGE_CODE)) {
    return "file-too-large";
  }
  return "invalid-file-type";
}

export type { DropzoneRejectionReason };
export { dropzoneRejectionReason };
