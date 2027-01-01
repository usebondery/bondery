import { getUserFacingError } from "@bondery/helpers/api";
import { errorNotificationTemplate, successNotificationTemplate } from "@bondery/mantine-next";
import { notifications } from "@mantine/notifications";
import { IconDownload, IconShare2, type TablerIcon } from "@tabler/icons-react";
import { useState, useSyncExternalStore } from "react";
import { downloadContactsVcard } from "@/lib/api/domains/contacts";
import {
  useCommonTranslations,
  useContactActionMenuTranslations,
} from "@/lib/i18n/generated/hooks";
import { saveFile } from "@/lib/shared/saveFile";
import {
  canShareVcardFile,
  createVcardFile,
  shareVcardFile,
  type VcardPerson,
} from "../utils/vcardFile";

/** What a browser can share never changes while the page is open. */
const subscribeToNothing = () => () => undefined;

interface VcardAction {
  icon: TablerIcon;
  isPending: boolean;
  key: "downloadVcard" | "shareVcard";
  label: string;
  run: (people: readonly VcardPerson[]) => Promise<void>;
}

/** Gets one vCard file of some people and passes it to `deliver`. */
function useVcardDelivery(deliver: (file: File) => Promise<void> | void, errorTitle: string) {
  const tCommon = useCommonTranslations();
  const [isPending, setIsPending] = useState(false);

  const deliverPeople = async (people: readonly VcardPerson[]) => {
    try {
      const response = await downloadContactsVcard(people.map(({ id }) => id));
      await deliver(createVcardFile(await response.blob(), people));
    } catch (error) {
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: errorTitle,
        }),
      );
    }
  };

  const run = async (people: readonly VcardPerson[]) => {
    setIsPending(true);
    await deliverPeople(people);
    setIsPending(false);
  };

  return { isPending, run };
}

/**
 * The vCard actions of this device, in the order of a menu. Every device can download the file.
 * Sharing it comes first where the share sheet takes a vCard.
 */
export function useVcardActions(): VcardAction[] {
  const t = useContactActionMenuTranslations();
  const canShare = useSyncExternalStore(
    subscribeToNothing,
    () => canShareVcardFile(),
    () => false,
  );

  const download = useVcardDelivery((file) => {
    saveFile(file, file.name);
    notifications.show(
      successNotificationTemplate({
        reason: "invisible",
        title: t("ExportSuccessDescription"),
      }),
    );
  }, t("ExportError"));
  const share = useVcardDelivery((file) => shareVcardFile(file), t("ShareVCardError"));

  const downloadAction: VcardAction = {
    ...download,
    icon: IconDownload,
    key: "downloadVcard",
    label: t("DownloadVCard"),
  };
  if (!canShare) {
    return [downloadAction];
  }
  return [
    { ...share, icon: IconShare2, key: "shareVcard", label: t("ShareVCard") },
    downloadAction,
  ];
}
