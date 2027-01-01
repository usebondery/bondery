"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import { WEBAPP_ROUTES } from "@bondery/helpers/globals/paths";
import {
  DropzoneContent,
  errorNotificationTemplate,
  ModalFooter,
  NumberedSteps,
  warningNotificationTemplate,
} from "@bondery/mantine-next";
import type { VCardPreparedContact, VCardSourceId } from "@bondery/schemas";
import {
  IMPORT_UPLOAD_MAX_BYTES,
  VCARD_IMPORT_COMMIT_BATCH_SIZE,
} from "@bondery/schemas/constants";
import { Alert, Center, Divider, Loader, Paper, Progress, Stack, Text } from "@mantine/core";
import { Dropzone } from "@mantine/dropzone";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { NavigationProgress } from "@mantine/nprogress";
import {
  IconAddressBook,
  IconArrowLeft,
  IconArrowRight,
  IconDeviceMobile,
  IconInfoCircle,
} from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import type { JSX } from "react";
import { useEffect, useRef, useState } from "react";
import { captureImportComplete } from "@/lib/analytics/imports";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { useModalDismiss } from "@/lib/modals";
import { routeAssert } from "@/lib/navigation/route/assert";
import {
  useCommitVCardImportMutation,
  useParseVCardImportMutation,
} from "@/lib/query/hooks/useImports";
import { useSettingsQuery } from "@/lib/query/hooks/useSettings";
import { useImporterNavigationProgress } from "../../hooks/useImporterNavigationProgress";
import { applyDetection } from "../import/applyDetection";
import { dropzoneRejectionReason } from "../import/dropzone-rejection";
import { ImportFinishedStep } from "../import/ImportFinishedStep";
import { ImportIntroStep } from "../import/ImportIntroStep";
import { ImportSourceLogo } from "../import/ImportSourceLogo";
import { ALL_IMPORT_ACCEPT } from "../import/import-file-kinds";
import { importSourceUi } from "../import/import-sources";
import { renderImportInstruction } from "../import/renderImportInstruction";
import { VCardImportPreviewStep } from "../import/VCardImportPreviewStep";
import {
  vcardRejectionMessage,
  vcardSourceDescription,
  vcardSourceSteps,
  vcardUploadCopy,
} from "../import/vcard-import-copy";
import { VCardImportModalTitle } from "./VCardImportModalTitle";

type Step = "intro" | "instructions" | "upload" | "processing" | "preview" | "finished";

const STEP_PROGRESS: Record<Step, number> = {
  finished: 100,
  instructions: 30,
  intro: 12,
  preview: 84,
  processing: 68,
  upload: 50,
};

function sortVCardContactsForPreview(contacts: VCardPreparedContact[]): VCardPreparedContact[] {
  return contacts
    .map((contact, index) => ({ contact, index }))
    .sort((left, right) => {
      const leftRank = left.contact.isValid ? 0 : 1;
      const rightRank = right.contact.isValid ? 0 : 1;
      if (leftRank !== rightRank) {
        return leftRank - rightRank;
      }
      return left.index - right.index;
    })
    .map((entry) => entry.contact);
}

function DetectionNote({ text }: { text: string | null }) {
  if (text === null) {
    return null;
  }

  return (
    <Alert color="blue" icon={<IconInfoCircle size={16} />} variant="light">
      {text}
    </Alert>
  );
}

export function VCardImportModal({
  modalId,
  showNavigationProgress = true,
  source,
}: {
  modalId: string;
  showNavigationProgress?: boolean;
  source: VCardSourceId;
}) {
  const tCommon = useCommonTranslations();
  const t = useSettingsPageTranslations("DataManagement.VCardImport");
  const router = useRouter();
  const parseImport = useParseVCardImportMutation();
  const commitImport = useCommitVCardImportMutation();
  const { data: settingsResult } = useSettingsQuery();
  const [activeSource, setActiveSource] = useState<VCardSourceId>(source);
  const [detectionNote, setDetectionNote] = useState<string | null>(null);
  const [step, setStep] = useState<Step>("intro");
  const [isParsing, setIsParsing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const [parsedContacts, setParsedContacts] = useState<VCardPreparedContact[]>([]);
  const [finishedStats, setFinishedStats] = useState<{
    imported: number;
    skipped: number;
  } | null>(null);
  const openRef = useRef<(() => void) | null>(null);
  const { brandName, fileKinds } = importSourceUi(activeSource);
  const uploadCopy = vcardUploadCopy(t, fileKinds);

  /**
   * Every valid contact. Nothing is selectable in the preview, so this is also what the import
   * commits.
   */
  const importableContacts = parsedContacts.filter((contact) => contact.isValid);

  const previewPeople = importableContacts.map((contact) => ({
    avatar: contact.avatarUri,
    firstName: contact.firstName,
    id: contact.tempId,
    lastName: contact.lastName,
  }));

  useImporterNavigationProgress({
    importProgress,
    step,
    stepProgress: STEP_PROGRESS,
  });

  const renderWithNavigationProgress = (content: JSX.Element) => (
    <>
      {showNavigationProgress ? <NavigationProgress /> : null}
      {content}
    </>
  );

  const isBlocking = isParsing || isImporting || step === "processing";
  const { closeModal } = useModalDismiss(modalId, isBlocking);

  // biome-ignore lint/correctness/useExhaustiveDependencies: step and isImporting are triggers: re-apply the modal chrome after each step change.
  useEffect(() => {
    modals.updateModal({
      modalId,
      // Every import step fits the same width, so the flow does not resize between steps.
      size: "lg",
      title: <VCardImportModalTitle source={activeSource} />,
    });
  }, [activeSource, isImporting, modalId, step]);

  const parseUpload = async (files: File[]) => {
    if (files.length === 0) {
      return;
    }

    setDetectionNote(null);
    setIsParsing(true);
    setStep("processing");

    const formData = new FormData();
    formData.append("source", activeSource);
    for (const file of files) {
      formData.append("files", file, file.name);
    }

    try {
      const result = await parseImport.mutateAsync(formData);

      const contacts = (result.contacts || []) as VCardPreparedContact[];
      const detection = applyDetection(activeSource, result.detectedSource ?? null);
      setActiveSource(detection.activeSource);
      if (detection.didSwitch) {
        setDetectionNote(
          t("DetectedNote", { app: importSourceUi(detection.activeSource).brandName }),
        );
      }
      setParsedContacts(sortVCardContactsForPreview(contacts));
      setStep("preview");
    } catch (error) {
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: t("ErrorTitle"),
        }),
      );
      setStep("upload");
    } finally {
      setIsParsing(false);
    }
  };

  const handleImport = async () => {
    if (importableContacts.length === 0) {
      notifications.show(
        warningNotificationTemplate({
          description: t("NoContactsSelected"),
          title: t("ErrorTitle"),
        }),
      );
      return;
    }

    setIsImporting(true);
    setImportProgress({ current: 0, total: importableContacts.length });
    const isFirstImport =
      settingsResult?.data?.importCompletedAt === null ||
      settingsResult?.data?.importCompletedAt === undefined;

    let totalImported = 0;
    let totalSkipped = 0;

    try {
      const batchSize = VCARD_IMPORT_COMMIT_BATCH_SIZE;
      for (let i = 0; i < importableContacts.length; i += batchSize) {
        const batch = importableContacts.slice(i, i + batchSize);
        const isLastBatch = i + batchSize >= importableContacts.length;

        const result = await commitImport.mutateAsync({
          body: { contacts: batch, source: activeSource },
          finalize: isLastBatch,
        });

        totalImported += result.importedCount ?? 0;
        totalSkipped += result.skippedCount ?? 0;

        setImportProgress({
          current: Math.min(i + batchSize, importableContacts.length),
          total: importableContacts.length,
        });
      }

      captureImportComplete("vcard", totalImported, isFirstImport, {
        vcardSource: activeSource,
        vcardSourceSelected: source,
      });

      setFinishedStats({ imported: totalImported, skipped: totalSkipped });
      setStep("finished");
    } catch (error) {
      notifications.show(
        errorNotificationTemplate({
          description: getUserFacingError(error, tCommon),
          title: t("ErrorTitle"),
        }),
      );
    } finally {
      setIsImporting(false);
      setImportProgress(null);
    }
  };

  const handleViewContacts = () => {
    closeModal();
    router.push(routeAssert(WEBAPP_ROUTES.PEOPLE));
  };

  if (step === "intro") {
    return renderWithNavigationProgress(
      <ImportIntroStep
        cancelLabel={t("Cancel")}
        continueLabel={t("Continue")}
        descriptions={[
          vcardSourceDescription(t, activeSource),
          t("IntroDescription2"),
          t("IntroDescription3"),
        ]}
        icon={IconDeviceMobile}
        iconColor="green"
        introTitle={t("IntroTitle", { app: brandName })}
        onCancel={closeModal}
        onContinue={() => setStep("instructions")}
        visual={<ImportSourceLogo size={80} sourceId={activeSource} />}
      />,
    );
  }

  if (step === "instructions") {
    return renderWithNavigationProgress(
      <Stack gap="md">
        <Paper p="md" radius="md" withBorder>
          <Stack gap="sm">
            <Text fw={600} size="sm" ta="center">
              {t("InstructionsTitle")}
            </Text>
            <Divider />
            <NumberedSteps
              steps={vcardSourceSteps(t, activeSource).map((instruction) => ({
                content: renderImportInstruction(t, instruction, tCommon("a11y.opensInNewTab")),
                id: instruction.text,
              }))}
            />
          </Stack>
        </Paper>

        <ModalFooter
          actionLabel={uploadCopy.haveFile}
          actionRightSection={<IconArrowRight size={16} />}
          backLabel={t("Back")}
          backLeftSection={<IconArrowLeft size={16} />}
          cancelLabel={t("Cancel")}
          onAction={() => setStep("upload")}
          onBack={() => setStep("intro")}
          onCancel={closeModal}
        />
      </Stack>,
    );
  }

  if (step === "upload") {
    return renderWithNavigationProgress(
      <Stack gap="md">
        <DetectionNote text={detectionNote} />
        <Dropzone
          accept={ALL_IMPORT_ACCEPT}
          loading={isParsing}
          maxFiles={1}
          maxSize={IMPORT_UPLOAD_MAX_BYTES}
          onDrop={(files) => {
            detachPromise(parseUpload(files));
          }}
          onReject={(fileRejections) => {
            notifications.show(
              errorNotificationTemplate({
                description: vcardRejectionMessage(
                  t,
                  dropzoneRejectionReason(fileRejections),
                  uploadCopy,
                ),
                title: t("ErrorTitle"),
              }),
            );
          }}
          openRef={openRef}
        >
          <DropzoneContent
            description={t("DropzoneDescription")}
            title={uploadCopy.dropzoneTitle}
          />
        </Dropzone>

        <ModalFooter
          actionLabel={uploadCopy.selectFile}
          actionLeftSection={<IconAddressBook size={16} />}
          backLabel={t("Back")}
          backLeftSection={<IconArrowLeft size={16} />}
          cancelLabel={t("Cancel")}
          onAction={() => openRef.current?.()}
          onBack={() => setStep("instructions")}
          onCancel={closeModal}
        />
      </Stack>,
    );
  }

  if (step === "processing") {
    return renderWithNavigationProgress(
      <Stack gap="lg" py="md">
        <Center>
          <Stack align="center" gap="sm">
            <Loader size="md" />
            <Text>{t("ProcessingContacts")}</Text>
          </Stack>
        </Center>
      </Stack>,
    );
  }

  if (isImporting && importProgress !== null) {
    const percentage = Math.round((importProgress.current / importProgress.total) * 100);
    return renderWithNavigationProgress(
      <Stack gap="lg" py="md">
        <Center>
          <Stack align="center" gap="md" maw={400} w="100%">
            <Text fw={600}>{t("ImportingTitle")}</Text>
            <Progress size="lg" value={percentage} w="100%" />
            <Text c="dimmed" size="sm">
              {t("ImportingProgress", {
                current: importProgress.current,
                total: importProgress.total,
              })}
            </Text>
          </Stack>
        </Center>
      </Stack>,
    );
  }

  if (step === "finished") {
    return renderWithNavigationProgress(
      <ImportFinishedStep
        closeLabel={tCommon("a11y.close")}
        description={finishedStats ? t("ImportSuccess", finishedStats) : undefined}
        hasPinsToAdd={importableContacts.some(({ addresses }) =>
          addresses.some(({ latitude }) => latitude === null),
        )}
        onClose={closeModal}
        onViewContacts={handleViewContacts}
        title={t("SuccessTitle")}
        viewContactsLabel={tCommon("actions.viewContacts")}
      />,
    );
  }

  return renderWithNavigationProgress(
    <VCardImportPreviewStep
      backLabel={t("Back")}
      cancelLabel={t("Cancel")}
      counts={[
        { label: t("TotalLabel"), value: parsedContacts.length },
        { isPrimary: true, label: t("WillAddLabel"), value: importableContacts.length },
      ]}
      description={t("PreviewDescription")}
      emptyLabel={t("NoContactsFound")}
      importLabel={t("ImportAction")}
      isImporting={isImporting}
      note={<DetectionNote text={detectionNote} />}
      onBack={() => setStep("upload")}
      onCancel={closeModal}
      onImport={() => {
        detachPromise(handleImport());
      }}
      people={previewPeople}
      peopleLabel={t("PeopleToAdd")}
      remainderLabel={
        importableContacts.length > 10
          ? t("AndMore", { count: importableContacts.length - 10 })
          : undefined
      }
    />,
  );
}
