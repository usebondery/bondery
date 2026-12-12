import { resourceLoader as bundledResourceLoader } from "@bondery/translations/loader";
import type { I18nConfig } from "next-i18next/proxy";
import { i18nProxyConfig } from "@/i18n.config";
import { isDevelopment } from "@/lib/env";
import { diskResourceLoader } from "@/lib/i18n/diskResourceLoader.server";

const config: I18nConfig = {
  ...i18nProxyConfig,
  resourceLoader: isDevelopment() ? diskResourceLoader : bundledResourceLoader,
};

export default config;
