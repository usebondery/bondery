"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import { WEBAPP_ROUTES } from "@bondery/helpers/globals/paths";
import {
  BrandMark,
  DropzoneContent,
  errorNotificationTemplate,
  ModalFooter,
  NumberedSteps,
  warningNotificationTemplate,
} from "@bondery/mantine-next";
import type { VCardPreparedContact } from "@bondery/schemas";
import {
  IMPORT_UPLOAD_MAX_BYTES,
  VCARD_IMPORT_COMMIT_BATCH_SIZE,
} from "@bondery/schemas/constants";
import { Center, Divider, Loader, Paper, Progress, Stack, Text } from "@mantine/core";
import { Dropzone, MIME_TYPES } from "@mantine/dropzone";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { NavigationProgress } from "@mantine/nprogress";
import { IconArrowLeft, IconArrowRight, IconFileSpreadsheet, IconMail } from "@tabler/icons-react";
import { useRouter } from "next/navigation";
import type { JSX } from "react";
import { useEffect, useRef, useState } from "react";
import { captureImportComplete } from "@/lib/analytics/imports";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { useModalDismiss } from "@/lib/modals";
import { routeAssert } from "@/lib/navigation/route/assert";
import {
  useCommitThunderbirdImportMutation,
  useParseThunderbirdImportMutation,
} from "@/lib/query/hooks/useImports";
import { useSettingsQuery } from "@/lib/query/hooks/useSettings";
import { useImporterNavigationProgress } from "../../hooks/useImporterNavigationProgress";
import {
  sortThunderbirdContactsForPreview,
  THUNDERBIRD_STEP_PROGRESS,
  type ThunderbirdImportStep,
} from "../../utils/thunderbird-import-helpers";
import { ImportFinishedStep } from "../import/ImportFinishedStep";
import { ImportIntroStep } from "../import/ImportIntroStep";
import { VCardImportPreviewStep } from "../import/VCardImportPreviewStep";
import { ThunderbirdImportModalTitle } from "./ThunderbirdImportModalTitle";

const THUNDERBIRD_UPLOAD_ACCEPT = {
  [MIME_TYPES.csv]: [".csv"],
  "application/csv": [".csv"],
  "application/vnd.ms-excel": [".csv"],
  "text/plain": [".csv"],
};

export function ThunderbirdImportModal({
  modalId,
  showNavigationProgress = true,
}: {
  modalId: string;
  showNavigationProgress?: boolean;
}) {
  const tCommon = useCommonTranslations();
  const t = useSettingsPageTranslations("DataManagement.ThunderbirdImport");
  const router = useRouter();
  const parseImport = useParseThunderbirdImportMutation();
  const commitImport = useCommitThunderbirdImportMutation();
  const { data: settingsResult } = useSettingsQuery();
  const [step, setStep] = useState<ThunderbirdImportStep>("intro");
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
    stepProgress: THUNDERBIRD_STEP_PROGRESS,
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
      size: "lg",
      title: <ThunderbirdImportModalTitle />,
    });
  }, [isImporting, modalId, step]);

  const parseUpload = async (files: File[]) => {
    if (files.length === 0) {
      return;
    }

    setIsParsing(true);
    setStep("processing");

    const formData = new FormData();
    for (const file of files) {
      formData.append("files", file, file.name);
    }

    try {
      const result = await parseImport.mutateAsync(formData);
      const contacts = (result.contacts || []) as VCardPreparedContact[];
      setParsedContacts(sortThunderbirdContactsForPreview(contacts));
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
      for (let index = 0; index < importableContacts.length; index += batchSize) {
        const batch = importableContacts.slice(index, index + batchSize);
        const isLastBatch = index + batchSize >= importableContacts.length;

        const result = await commitImport.mutateAsync({
          body: { contacts: batch },
          finalize: isLastBatch,
        });

        totalImported += result.importedCount ?? 0;
        totalSkipped += result.skippedCount ?? 0;

        setImportProgress({
          current: Math.min(index + batchSize, importableContacts.length),
          total: importableContacts.length,
        });
      }

      captureImportComplete("thunderbird", totalImported, isFirstImport);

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
        descriptions={[t("IntroDescription1"), t("IntroDescription2"), t("IntroDescription3")]}
        icon={IconMail}
        iconColor="blue"
        introTitle={t("IntroTitle")}
        onCancel={closeModal}
        onContinue={() => setStep("instructions")}
        visual={<BrandMark name="thunderbird" size={80} />}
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
              steps={[
                t("InstructionStep1"),
                t("InstructionStep2"),
                t("InstructionStep3"),
                t("InstructionStep4"),
              ].map((instruction) => ({
                content: instruction,
                id: instruction,
              }))}
            />
          </Stack>
        </Paper>

        <ModalFooter
          actionLabel={t("HaveCsvFile")}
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
        <Dropzone
          accept={THUNDERBIRD_UPLOAD_ACCEPT}
          loading={isParsing}
          maxFiles={1}
          maxSize={IMPORT_UPLOAD_MAX_BYTES}
          onDrop={(files) => {
            detachPromise(parseUpload(files));
          }}
          onReject={() => {
            notifications.show(
              errorNotificationTemplate({
                description: t("InvalidFile"),
                title: t("ErrorTitle"),
              }),
            );
          }}
          openRef={openRef}
        >
          <DropzoneContent description={t("DropzoneDescription")} title={t("DropzoneTitle")} />
        </Dropzone>

        <ModalFooter
          actionLabel={t("SelectCsvFile")}
          actionLeftSection={<IconFileSpreadsheet size={16} />}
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
