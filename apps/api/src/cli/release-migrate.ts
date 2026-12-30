import { runReleaseMigrate } from "@bondery/db/release-migrate";
import { provisionOAuthClients } from "../lib/bootstrap/provision-oauth-clients.js";
import { provisionPlatformAdmins } from "../lib/bootstrap/provision-platform-admins.js";
import { assertSafeSecretsBeforeMigration } from "../lib/platform/required-env.js";

async function main(): Promise<void> {
  assertSafeSecretsBeforeMigration();
  await runReleaseMigrate({
    provisionOAuthClients,
    provisionPlatformAdmins,
  });
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
