import type { VCardSourceId } from "@bondery/schemas";
import type { TranslateFn } from "@bondery/translations";
import { importSourceUi } from "./import-sources";

type VCardImportT = TranslateFn<"SettingsPage", "DataManagement.VCardImport">;

function vcardSourceTitle(t: VCardImportT, sourceId: VCardSourceId): string {
  const app = importSourceUi(sourceId).brandName;
  switch (sourceId) {
    case "apple":
      return t("Sources.apple.Title", { app });
    case "google":
      return t("Sources.google.Title", { app });
    case "nextcloud":
      return t("Sources.nextcloud.Title", { app });
    case "other":
      return t("Sources.other.Title");
    case "proton":
      return t("Sources.proton.Title", { app });
    case "samsung":
      return t("Sources.samsung.Title", { app });
  }
}

function vcardSourceDescription(t: VCardImportT, sourceId: VCardSourceId): string {
  switch (sourceId) {
    case "apple":
      return t("Sources.apple.Description");
    case "google":
      return t("Sources.google.Description");
    case "nextcloud":
      return t("Sources.nextcloud.Description");
    case "other":
      return t("Sources.other.Description");
    case "proton":
      return t("Sources.proton.Description");
    case "samsung":
      return t("Sources.samsung.Description");
  }
}

function vcardSourceSteps(t: VCardImportT, sourceId: VCardSourceId): string[] {
  switch (sourceId) {
    case "apple":
      return [
        t("Sources.apple.Step1"),
        t("Sources.apple.Step2"),
        t("Sources.apple.Step3"),
        t("Sources.apple.Step4"),
        t("UploadStep"),
      ];
    case "google":
      return [
        t("Sources.google.Step1"),
        t("Sources.google.Step2"),
        t("Sources.google.Step3"),
        t("UploadStep"),
      ];
    case "nextcloud":
      return [
        t("Sources.nextcloud.Step1"),
        t("Sources.nextcloud.Step2"),
        t("Sources.nextcloud.Step3"),
        t("UploadStep"),
      ];
    case "other":
      return [
        t("Sources.other.Step1"),
        t("Sources.other.Step2"),
        t("Sources.other.Step3"),
        t("UploadStep"),
      ];
    case "proton":
      return [
        t("Sources.proton.Step1"),
        t("Sources.proton.Step2"),
        t("Sources.proton.Step3"),
        t("UploadStep"),
      ];
    case "samsung":
      return [
        t("Sources.samsung.Step1"),
        t("Sources.samsung.Step2"),
        t("Sources.samsung.Step3"),
        t("Sources.samsung.Step4"),
        t("UploadStep"),
      ];
  }
}

export { vcardSourceDescription, vcardSourceSteps, vcardSourceTitle };
