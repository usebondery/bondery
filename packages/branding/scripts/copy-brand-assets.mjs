/**
 * tsc does not copy non-TypeScript files. Modules resolve these assets relative to the compiled
 * file (`new URL("../assets/...", import.meta.url)`), so they must sit in dist too:
 * the official Anthropic mark (`AnthropicIcon`), the sign-in drawings (`SignInArt`) and the OG
 * image fonts (`og/fonts.ts`).
 */
import { cpSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const brandsDir = join(root, "dist/assets/brands");

mkdirSync(brandsDir, { recursive: true });
cpSync(join(root, "src/assets/brands/anthropic.svg"), join(brandsDir, "anthropic.svg"));
cpSync(join(root, "src/assets/sign-in"), join(root, "dist/assets/sign-in"), { recursive: true });
cpSync(join(root, "src/assets/fonts"), join(root, "dist/assets/fonts"), { recursive: true });
