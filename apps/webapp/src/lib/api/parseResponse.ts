import { buildApiErrorFromResponse } from "@bondery/helpers/api";
import { parseJson } from "@bondery/helpers/boundary";
import type { z } from "zod";

/** Throws `ApiError` for a non-2xx response. */
export async function assertApiResponseOk(response: Response): Promise<void> {
  if (!response.ok) {
    throw buildApiErrorFromResponse({
      bodyText: await response.text(),
      status: response.status,
    });
  }
}

/**
 * Reads a 2xx body against `schema`. Throws `ApiError` for a non-2xx response, and
 * `BoundaryDataError` for a body of another shape.
 */
export async function parseApiJsonResponse<S extends z.ZodType>(
  response: Response,
  schema: S,
  source: string,
): Promise<z.output<S>> {
  await assertApiResponseOk(response);
  return parseJson(await response.text(), schema, source);
}

/** Like `parseApiJsonResponse`, but a failure of any kind gives `null`. */
export async function parseApiJsonResponseOrNull<S extends z.ZodType>(
  response: Response,
  schema: S,
  source: string,
): Promise<z.output<S> | null> {
  if (!response.ok) {
    return null;
  }

  const text = await response.text();
  try {
    return parseJson(text, schema, source);
  } catch {
    return null;
  }
}

export { ApiError } from "@bondery/helpers/api";
