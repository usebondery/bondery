import type { z } from "zod";

/**
 * A value from outside the program does not have the shape its schema states.
 *
 * `issues` holds the path and the code of each fault. It never holds the value, because the value
 * can be personal data and this error goes to logs and to error tracking.
 */
class BoundaryDataError extends Error {
  readonly issues: readonly string[];
  readonly source: string;

  constructor(source: string, issues: readonly string[]) {
    super(`Unexpected data from ${source}: ${issues.join(", ")}`);
    this.name = "BoundaryDataError";
    this.issues = issues;
    this.source = source;
  }
}

const UUID_RE = /[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/giu;

/** More issues than this do not help to find the cause, and make the log line long. */
const MAX_REPORTED_ISSUES = 10;

function describeIssues(error: z.core.$ZodError): string[] {
  return error.issues
    .slice(0, MAX_REPORTED_ISSUES)
    .map((issue) => `${issue.path.map(String).join(".") || "(root)"} ${issue.code}`);
}

/** Parses JSON text. */
function parseText(text: string, source: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    // biome-ignore lint/style/useErrorCause: the `SyntaxError` of the engine quotes the text, which can be personal data.
    throw new BoundaryDataError(source, ["(root) invalid_json"]);
  }
}

/**
 * Names a request in an error. It drops the query, which can hold a name that the user searched
 * for, and it replaces each record id.
 */
function requestSource(path: string, method = "GET"): string {
  const [pathname = ""] = path.split("?");
  return `${method.toUpperCase()} ${pathname.replace(UUID_RE, ":id")}`;
}

/** Returns `value` with the type of `schema`, or throws `BoundaryDataError`. */
function parseBoundary<S extends z.ZodType>(
  value: unknown,
  schema: S,
  source: string,
): z.output<S> {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new BoundaryDataError(source, describeIssues(parsed.error));
  }
  return parsed.data;
}

/** Parses JSON text against `schema`, or throws `BoundaryDataError`. */
function parseJson<S extends z.ZodType>(text: string, schema: S, source: string): z.output<S> {
  return parseBoundary(parseText(text, source), schema, source);
}

/** Reads the JSON body of `response` against `schema`, or throws `BoundaryDataError`. */
async function readJson<S extends z.ZodType>(
  response: Response,
  schema: S,
  source: string,
): Promise<z.output<S>> {
  return parseJson(await response.text(), schema, source);
}

export { BoundaryDataError, parseBoundary, parseJson, readJson, requestSource };
