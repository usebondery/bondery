import { readdirSync } from "node:fs";

const FLOWS_DIR = new URL("../flows/", import.meta.url);

/** Names of the boards, from the files in `design/flows/`. */
export function listFlows() {
  return readdirSync(FLOWS_DIR)
    .filter((file) => file.endsWith(".mjs"))
    .map((file) => file.slice(0, -".mjs".length))
    .sort();
}

/** Loads the board `design/flows/<name>.mjs`. */
export async function loadFlow(name) {
  return await import(new URL(`${name}.mjs`, FLOWS_DIR).href);
}
