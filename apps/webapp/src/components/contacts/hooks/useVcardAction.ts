import { getUserFacingError } from "@bondery/helpers/api";
import { errorNotificationTemplate, successNotificationTemplate } from "@bondery/mantine-next";
import { notifications } from "@mantine/notifications";
import { useState, useSyncExternalStore } from "react";
import { downloadContactsVcard } from "@/lib/api/domains/contacts";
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
  isPending: boolean;
  label: string;
  run: (people: readonly VcardPerson[]) => Promise<void>;
}

/** Hands over one vCard file of some people: through the share sheet where that works, else as a download. */
export function useVcardAction(): VcardAction {
  const t = useContactActionMenuTranslations();
  const tCommon = useCommonTranslations();
  const canShare = useSyncExternalStore(
    subscribeToNothing,
    () => canShareVcardFile(),
    () => false,
  );

  const [isPending, setIsPending] = useState(false);

  const handOver = async (people: readonly VcardPerson[]) => {
    try {
      const response = await downloadContactsVcard(people.map(({ id }) => id));
      const file = createVcardFile(await response.blob(), people);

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

  const run = async (people: readonly VcardPerson[]) => {
    setIsPending(true);
    await handOver(people);
    setIsPending(false);
  };

  return { isPending, label: canShare ? t("ShareVCard") : t("DownloadVCard"), run };
}
