/**
 * The one check of a server's settings before it starts (docs/adr/0048).
 *
 * It reads the rules from the env manifest and returns every problem at once, so an operator
 * fixes `.env` in one pass. The API, the web app and the website all use it.
 */
import { ENV_MANIFEST } from "#env/manifest-entries.js";
import type { EnvVarDef, GeneratedSecret, TargetId } from "#env/manifest-types.js";

type EnvProblemReason = "invalid-url" | "missing" | "public-example" | "too-short";

interface EnvProblem {
  /** For the operator. Never contains the value or its length. */
  message: string;
  name: string;
  reason: EnvProblemReason;
  /** An `error` stops the startup. A `warning` is only reported. */
  severity: "error" | "warning";
}

interface FindEnvProblemsInput {
  env: Readonly<Record<string, string | undefined>>;
  /** `NODE_ENV`. Values are checked in production only: development and tests use the examples. */
  environment: string;
  /** Names that this deployment needs on top of the manifest, such as keys of an enabled feature. */
  extraRequired?: readonly string[];
  target: TargetId;
}

const CREATE_SECRET_HINT = "Create a new value with: openssl rand -hex 32";
const SECRETS_DOCS_URL = "https://usebondery.com/docs/deploy/secrets";
const VERSION_PREFIX_PATTERN = /^\d+:/u;
const LOCAL_HOST_PATTERN = /^(?:localhost|.+\.localhost|127(?:\.\d+){3}|0\.0\.0\.0|\[::1?\])$/u;
const EXAMPLE_HOST_PATTERN = /^(?:.+\.)?example\.com$/u;

/** The secrets in a value, current one first. Only a versioned value holds more than one. */
function splitSecrets(value: string, isVersioned: boolean): string[] {
  if (!isVersioned) {
    return [value.trim()];
  }
  return value
    .split(",")
    .map((part) => part.trim().replace(VERSION_PREFIX_PATTERN, ""))
    .filter(Boolean);
}

/** Every value of this variable that is public, because an example file or this repo holds it. */
function publicValues(entry: EnvVarDef, isVersioned: boolean): Set<string> {
  const examples = [
    entry.exampleValue,
    entry.deployExample?.value,
    entry.opsExample?.value,
    entry.boot?.value,
  ];
  return new Set(
    examples.flatMap((example) => (example ? splitSecrets(example, isVersioned) : [])),
  );
}

function findSecretProblems(
  name: string,
  value: string,
  entry: EnvVarDef,
  { ifExample, isVersioned = false, minLength = 0 }: GeneratedSecret,
): EnvProblem[] {
  const isTemplate = (secret: string) => secret.startsWith("<") && secret.endsWith(">");
  const examples = publicValues(entry, isVersioned);
  const [current = "", ...older] = splitSecrets(value, isVersioned);
  // Better Auth encrypts its signing key with this secret. Without the old version, it cannot
  // read that key, and nobody can sign in.
  const hint = isVersioned
    ? `${CREATE_SECRET_HINT}. Put it in front and keep the old one: 2:<new>,1:<old>`
    : CREATE_SECRET_HINT;

  if (examples.has(current) || isTemplate(current)) {
    // A new value for a secret that only warns needs more steps than an edit of `.env`.
    const action =
      ifExample === "refuse" ? hint : `Follow the steps in ${SECRETS_DOCS_URL} to replace it`;
    return [
      {
        message: `${name} is the public example value, which anyone can read. ${action}`,
        name,
        reason: "public-example",
        severity: ifExample === "refuse" ? "error" : "warning",
      },
    ];
  }

  if (current.length < minLength) {
    return [
      {
        message: `${name} must have at least ${minLength} characters. ${hint}`,
        name,
        reason: "too-short",
        severity: "error",
      },
    ];
  }
  // Only a warning: the operator must keep an unsafe old version until nothing needs it.
  if (older.some((secret) => examples.has(secret))) {
    return [
      {
        message: `${name} still has the public example as an older version. Remove it as described in ${SECRETS_DOCS_URL}`,
        name,
        reason: "public-example",
        severity: "warning",
      },
    ];
  }
  return [];
}

function findUrlProblem(name: string, value: string): EnvProblem | null {
  const problem = (message: string): EnvProblem => ({
    message: `${name} ${message}`,
    name,
    reason: "invalid-url",
    severity: "error",
  });

  if (!URL.canParse(value)) {
    return problem("must be a full URL, for example https://app.your-domain.com");
  }
  const { hostname, protocol } = new URL(value);
  if (protocol !== "https:" && protocol !== "http:") {
    return problem("must start with https://");
  }
  if (EXAMPLE_HOST_PATTERN.test(hostname)) {
    return problem("is still the example.com placeholder. Set your own domain");
  }
  if (LOCAL_HOST_PATTERN.test(hostname)) {
    return problem("must not point at localhost in production");
  }
  return null;
}

/**
 * Every problem in the settings of one server, in manifest order.
 *
 * A generated secret is also checked when it belongs to another app but this process can see it.
 * The API container gets the whole `.env`, so it can report the whole file.
 */
export function findEnvProblems({
  env,
  environment,
  extraRequired = [],
  target,
}: FindEnvProblemsInput): EnvProblem[] {
  const isProduction = environment === "production";
  const problems: EnvProblem[] = [];
  const checked = new Set<string>();

  const reportMissing = (name: string): void => {
    problems.push({ message: `${name} is missing`, name, reason: "missing", severity: "error" });
  };

  for (const entry of ENV_MANIFEST) {
    const entryTarget = entry.targets.find((candidate) => candidate.id === target);
    if (!(entryTarget || entry.generated)) {
      continue;
    }

    const name = entryTarget?.runtimeName ?? entry.canonical;
    const value = env[name]?.trim();
    const requiredIn: readonly string[] = entry.requiredIn;
    checked.add(name);

    if (!value) {
      const isRequired = requiredIn.includes(environment) || extraRequired.includes(name);
      if (entryTarget && isRequired) {
        reportMissing(name);
      }
      continue;
    }
    if (!isProduction) {
      continue;
    }
    if (entry.generated) {
      problems.push(...findSecretProblems(name, value, entry, entry.generated));
    }
    if (entry.isPublicUrl) {
      const problem = findUrlProblem(name, value);
      if (problem) {
        problems.push(problem);
      }
    }
  }

  for (const name of extraRequired) {
    if (!(checked.has(name) || env[name]?.trim())) {
      reportMissing(name);
    }
  }
  return problems;
}

/**
 * Throws one error that lists every problem that must stop the startup.
 *
 * @returns The warnings, for the caller to print.
 */
export function assertNoEnvProblems(problems: readonly EnvProblem[]): EnvProblem[] {
  const errors = problems.filter((problem) => problem.severity === "error");
  if (errors.length > 0) {
    const list = errors.map((problem) => `  - ${problem.message}`).join("\n");
    throw new Error(`Fix these settings before you start again:\n${list}`);
  }
  return problems.filter((problem) => problem.severity === "warning");
}

export type { EnvProblem, EnvProblemReason, FindEnvProblemsInput };
