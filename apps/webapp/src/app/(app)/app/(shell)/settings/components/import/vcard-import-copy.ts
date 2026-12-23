import type { VCardSourceId } from "@bondery/schemas";
import { IMPORT_UPLOAD_MAX_MIB } from "@bondery/schemas/constants";
import type { LooseTranslateFn, TranslateFn } from "@bondery/translations";
import type { DropzoneRejectionReason } from "./dropzone-rejection";
import { ALL_IMPORT_FILE_KINDS } from "./import-file-kinds";
import { type ImportFileKind, type ImportStep, importSourceUi } from "./import-sources";

type VCardImportT = TranslateFn<"SettingsPage", "DataManagement.VCardImport">;

/** A step that carries a link. The catalog string wraps the link text in `<exportLink>…</exportLink>`. */
type LinkedImportStep = ImportStep & { link: string };

/**
 * One line of the instructions. `text` is the catalog string as `t` returns it: plain for a step
 * without a link, and holding the `<exportLink>` tag for a step with one. `linked` is the step to render
 * as a translated string with an anchor, or `null` for a step that is plain text.
 */
interface VCardInstruction {
  linked: LinkedImportStep | null;
  text: string;
}

interface VCardUploadCopy {
  dropzoneTitle: string;
  haveFile: string;
  invalidFile: string;
  selectFile: string;
  uploadStep: string;
}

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
    case "outlook":
      return t("Sources.outlook.Title", { app });
    case "proton":
      return t("Sources.proton.Title", { app });
    case "samsung":
      return t("Sources.samsung.Title", { app });
    case "seznam":
      return t("Sources.seznam.Title", { app });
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
    case "outlook":
      return t("Sources.outlook.Description");
    case "proton":
      return t("Sources.proton.Description");
    case "samsung":
      return t("Sources.samsung.Description");
    case "seznam":
      return t("Sources.seznam.Description");
  }
}

/** Wording for a list of file kinds. A list with a CSV names both types, a vCard-only list names `.vcf`. */
function uploadWording(t: VCardImportT, fileKinds: readonly ImportFileKind[]): VCardUploadCopy {
  if (fileKinds.includes("csv")) {
    return {
      dropzoneTitle: t("DropzoneTitleCsvOrVcf"),
      haveFile: t("HaveCsvOrVcfFile"),
      invalidFile: t("InvalidFileCsvOrVcf"),
      selectFile: t("SelectCsvOrVcfFile"),
      uploadStep: t("UploadStepCsvOrVcf"),
    };
  }

  return {
    dropzoneTitle: t("DropzoneTitle"),
    haveFile: t("HaveVcfFile"),
    invalidFile: t("InvalidFile"),
    selectFile: t("SelectVcfFile"),
    uploadStep: t("UploadStep"),
  };
}

/**
 * Copy about the file the user uploads. The title, the "I have the file" label, the select
 * button, and the upload step name the file types THIS source exports. The invalid-file message
 * names every type the dropzone accepts, because the dropzone takes all of them on every tile
 * (detection decides what a file is, not the tile).
 */
function vcardUploadCopy(t: VCardImportT, fileKinds: readonly ImportFileKind[]): VCardUploadCopy {
  return {
    ...uploadWording(t, fileKinds),
    invalidFile: uploadWording(t, ALL_IMPORT_FILE_KINDS).invalidFile,
  };
}

/**
 * The message for a drop that the dropzone refused. A file of the wrong type gets the invalid-file
 * text of the upload copy. A drop of several files and a file over the limit get their own text,
 * so the user knows what to change.
 */
function vcardRejectionMessage(
  t: VCardImportT,
  reason: DropzoneRejectionReason,
  uploadCopy: Pick<VCardUploadCopy, "invalidFile">,
): string {
  switch (reason) {
    case "file-too-large":
      return t("FileTooLarge", { maxMb: IMPORT_UPLOAD_MAX_MIB });
    case "too-many-files":
      return t("OneFileOnly");
    case "invalid-file-type":
      return uploadCopy.invalidFile;
  }
}

/**
 * The instructions of a source: its export steps, then its upload step. A step with a link keeps
 * the `<exportLink>` tag in `text`, so the modal can render the anchor.
 */
function vcardSourceSteps(t: VCardImportT, sourceId: VCardSourceId): VCardInstruction[] {
  const { fileKinds, steps } = importSourceUi(sourceId);
  const exportInstructions = steps.map(
    (step): VCardInstruction => ({
      linked: step.link === undefined ? null : { ...step, link: step.link },
      text: (t as LooseTranslateFn)(step.key, step.values),
    }),
  );
  return [...exportInstructions, { linked: null, text: vcardUploadCopy(t, fileKinds).uploadStep }];
}

export type { LinkedImportStep, VCardInstruction, VCardUploadCopy };
export {
  vcardRejectionMessage,
  vcardSourceDescription,
  vcardSourceSteps,
  vcardSourceTitle,
  vcardUploadCopy,
};
