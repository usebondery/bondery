import { runReleaseMigrate } from "@bondery/db/release-migrate";
import { holdConsoleOutput } from "@bondery/helpers/boot";
import { bootStep, bootStepDone, bootStepFail } from "../platform/boot/progress.js";
import { ensureStorageBuckets } from "../storage/ensure-buckets.js";
import { provisionOAuthClients } from "./provision-oauth-clients.js";
import { provisionPlatformAdmins } from "./provision-platform-admins.js";

function isDevFlagEnabled(name: string): boolean {
  const flag = process.env[name]?.trim().toLowerCase();
  return flag === "1" || flag === "true" || flag === "yes";
}

/**
 * Host-run dev bootstrap — Compose `pre_start` handles production.
 *
 * The provisioning code logs one line per bucket and client, which production logs want and
 * the dev terminal does not. The lines are held back while the steps run and print only if
 * a step fails. Warnings stay visible.
 */
export async function runDevelopmentBootstrap(): Promise<void> {
  const held = holdConsoleOutput();
  let currentStep: string | null = null;
  const begin = (name: string): void => {
    currentStep = name;
    bootStep(name);
  };
  const done = (name: string): void => {
    bootStepDone(name);
    currentStep = null;
  };

  try {
    if (!isDevFlagEnabled("BONDERY_DEV_SKIP_RELEASE_MIGRATE")) {
      begin("Database migrations");
      await runReleaseMigrate({
        provisionOAuthClients: async () => {
          done("Database migrations");
          begin("OAuth clients");
          await provisionOAuthClients();
        },
        provisionPlatformAdmins: async () => {
          await provisionPlatformAdmins();
          done("OAuth clients");
        },
      });
    }

    if (!isDevFlagEnabled("BONDERY_DEV_SKIP_STORAGE_BUCKETS")) {
      begin("Storage buckets");
      await ensureStorageBuckets();
      done("Storage buckets");
    }
  } catch (error) {
    held.release();
    if (currentStep !== null) {
      bootStepFail(currentStep, error instanceof Error ? error : new Error(String(error)));
    }
    held.flush();
    throw error;
  } finally {
    held.release();
  }
}
