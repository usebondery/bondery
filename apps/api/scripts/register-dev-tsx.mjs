/**
 * Starts `tsx` for `pnpm run dev`, which loads workspace packages as source.
 *
 * tsx applies a tsconfig only to the files that its `include` matches. With the API tsconfig, the
 * `.tsx` files of `@bondery/emails` get the classic JSX transform and fail with "React is not
 * defined". `tsconfig.dev.json` includes them.
 */
import { fileURLToPath } from "node:url";

process.env.TSX_TSCONFIG_PATH = fileURLToPath(new URL("../tsconfig.dev.json", import.meta.url));

await import("tsx");
