import { getUserFacingError } from "@bondery/helpers/api";
import { errorNotificationTemplate, successNotificationTemplate } from "@bondery/mantine-next";
import { notifications } from "@mantine/notifications";
import { useSyncExternalStore } from "react";
import { downloadContactVcard } from "@/lib/api/domains/contacts";
import {
  useCommonTranslations,
  useContactActionMenuTranslations,
} from "@/lib/i18n/generated/hooks";
import {
  canShareVcardFile,
  createVcardFile,
  saveVcardFile,
  shareVcardFile,
  type VcardPerson,
} from "../utils/vcardFile";

/** What a browser can share never changes while the page is open. */
const subscribeToNothing = () => () => undefined;

interface VcardAction {
  label: string;
  run: (person: VcardPerson) => Promise<void>;
}

/** Hands over the vCard of a person: through the share sheet where that works, else as a download. */
export function useVcardAction(): VcardAction {
  const t = useContactActionMenuTranslations();
  const tCommon = useCommonTranslations();
  const canShare = useSyncExternalStore(
    subscribeToNothing,
    () => canShareVcardFile(),
    () => false,
  );

  const run = async (person: VcardPerson) => {
    try {
      const response = await downloadContactVcard(person.id);
      const file = createVcardFile(await response.blob(), person);

      if (canShare && (await shareVcardFile(file)) !== "refused") {
        return;
      }

      saveVcardFile(file);
      notifications.show(
        successNotificationTemplate({
          reason: "invisible",
          title: t("ExportSuccessDescription"),
        }),
      );
    } catch (error) {
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: canShare ? t("ShareVCardError") : t("ExportError"),
        }),
      );
    }
  };

  return { label: canShare ? t("ShareVCard") : t("DownloadVCard"), run };
}
