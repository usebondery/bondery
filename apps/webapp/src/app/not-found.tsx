import { initServerI18next } from "next-i18next/server";
import { MissingPage } from "@/components/shell/missing/MissingPage";
import i18nConfig from "@/i18n.config";
import { PreloadedLocaleProvider } from "@/lib/i18n/PreloadedLocaleProvider";

initServerI18next(i18nConfig);

/** An address outside `/app`. There is no shell here, so the page brings its own translations. */
export default function RootNotFound() {
  return (
    <PreloadedLocaleProvider groups={["web.shell"]}>
      <MissingPage isStandalone kind="page" />
    </PreloadedLocaleProvider>
  );
}
