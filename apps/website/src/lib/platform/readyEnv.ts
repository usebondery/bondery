import { assertNoEnvProblems, findEnvProblems } from "@bondery/helpers/env/find-env-problems";
import { getStartupEnv } from "@/lib/env";

/**
 * Fails with one list of every missing or placeholder setting. The startup and the readiness
 * probe use it.
 *
 * It reads through `lib/env.ts` rather than `lib/config.ts`, because `config.ts` carries
 * `server-only` and throws at load when a value is missing. A probe must report that failure as a
 * status code, not crash the module graph.
 */
export function validateWebsiteRuntimeEnv(): void {
  const env = getStartupEnv();
  assertNoEnvProblems(
    findEnvProblems({ env, environment: env["NODE_ENV"] ?? "development", target: "website" }),
  );
}
