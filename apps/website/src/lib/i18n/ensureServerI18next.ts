import "server-only";

import { initServerI18next } from "next-i18next/server";
import i18nConfig from "@/i18n.config.server";
import { isDevelopment } from "@/lib/env";

const NEXT_I18NEXT_SERVER = Symbol.for("next-i18next.server");

/** HMR keeps the next-i18next singleton; drop it in dev so a new resourceLoader attaches. */
if (isDevelopment()) {
  const shared = (globalThis as Record<symbol, { state: unknown } | undefined>)[
    NEXT_I18NEXT_SERVER
  ];
  if (shared) {
    shared.state = null;
  }
}

initServerI18next(i18nConfig);
