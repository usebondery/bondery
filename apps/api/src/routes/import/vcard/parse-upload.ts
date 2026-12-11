import type { VCardSourceId } from "@bondery/schemas";
import { vcardSourceIdSchema } from "@bondery/schemas";
import type { FastifyRequest } from "fastify";
import type { UploadFile } from "../../../lib/data/select-fragments.js";
import { UPLOAD_LIMITS } from "../../../lib/platform/config.js";

/** Name of the optional multipart text field that carries the source the user picked. */
const SOURCE_FIELD_NAME = "source";

/** What the parse route reads from the multipart body. */
interface ParseUpload {
  files: UploadFile[];
  /** The source the user picked, or `null` when the request names none or an unknown one. */
  source: VCardSourceId | null;
}

/**
 * Reads the source hint from a multipart text field. An unknown or non-text value is no hint,
 * never an error: the hint only helps a format that has no marker in its content.
 */
function toSourceHint(value: unknown): VCardSourceId | null {
  const parsed = vcardSourceIdSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/**
 * Reads the files and the optional `source` field of a parse request. The stream is capped at
 * `UPLOAD_LIMITS.vcard` per file, so an over-size file fails while it streams. Parts without a
 * file name and text fields other than `source` are skipped. The `source` field may come before
 * or after the files.
 */
async function readParseUpload(request: FastifyRequest): Promise<ParseUpload> {
  const files: UploadFile[] = [];
  let source: VCardSourceId | null = null;

  for await (const part of request.parts({ limits: { fileSize: UPLOAD_LIMITS.vcard } })) {
    if (part.type !== "file") {
      if (part.fieldname === SOURCE_FIELD_NAME) {
        source = toSourceHint(part.value);
      }
      continue;
    }

    const content = await part.toBuffer();
    if (!content || !part.filename) {
      continue;
    }

    files.push({ content, fileName: part.filename });
  }

  return { files, source };
}

export type { ParseUpload };
export { readParseUpload, SOURCE_FIELD_NAME, toSourceHint };
