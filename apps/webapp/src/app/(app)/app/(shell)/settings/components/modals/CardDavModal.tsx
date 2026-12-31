"use client";

import { getUserFacingError } from "@bondery/helpers/api";
import { detachPromise } from "@bondery/helpers/async";
import { errorNotificationTemplate, ModalFooter } from "@bondery/mantine-next";
import { CARDDAV_LIMITS, type CarddavCredentials } from "@bondery/schemas";
import { Stack, Text, TextInput } from "@mantine/core";
import { modals } from "@mantine/modals";
import { notifications } from "@mantine/notifications";
import { useState } from "react";
import { mintStepUpNonce } from "@/lib/api/domains/step-up";
import { ensureFreshIdentity } from "@/lib/auth/reconfirm";
import { useCommonTranslations, useSettingsPageTranslations } from "@/lib/i18n/generated/hooks";
import { useModalDismiss } from "@/lib/modals";
import {
  useCreateCarddavDeviceMutation,
  useRotateCarddavDeviceMutation,
} from "@/lib/query/hooks/useCarddav";
import { CardDavAboutStep } from "../carddav/CardDavAboutStep";
import { CardDavRevealStep } from "../carddav/CardDavRevealStep";
import { CardDavWaitingStep } from "../carddav/CardDavWaitingStep";

type CardDavStep = "about" | "name" | "rotate" | "reveal" | "waiting";

interface CardDavRotateTarget {
  id: string;
  name: string;
}

interface CardDavModalProps {
  initialStep: "about" | "name";
  modalId: string;
  rotateDevice: CardDavRotateTarget | undefined;
}

/** The device the reveal step belongs to, and what its sync baseline is. */
interface CardDavTarget {
  baseline: string | null;
  id: string;
  name: string;
}

/**
 * The CardDAV setup flow: about, name, reveal, waiting. A rotate starts at its own confirm
 * step and then joins the same reveal and waiting steps.
 *
 * The device password lives only in this component's state while the reveal step shows. It
 * is dropped when the reader continues, and nothing else stores it: not React Query (the
 * mutations use `gcTime: 0`), not browser storage, not analytics.
 */
export function CardDavModal({ initialStep, modalId, rotateDevice }: CardDavModalProps) {
  const t = useSettingsPageTranslations("CardDav");
  const tApiKeys = useSettingsPageTranslations("ApiKeys");
  const tCommon = useCommonTranslations();
  const [step, setStep] = useState<CardDavStep>(rotateDevice ? "rotate" : initialStep);
  const [name, setName] = useState("");
  const [credentials, setCredentials] = useState<CarddavCredentials | null>(null);
  const [target, setTarget] = useState<CardDavTarget | null>(null);
  const [isMinting, setIsMinting] = useState(false);
  const [isChecking, setIsChecking] = useState(false);

  const createMutation = useCreateCarddavDeviceMutation();
  const rotateMutation = useRotateCarddavDeviceMutation();

  const trimmedName = name.trim();
  const isBlocking = isMinting || createMutation.isPending || rotateMutation.isPending;
  const { closeModal } = useModalDismiss(modalId, isBlocking);

  const showError = (title: string, error: unknown) => {
    notifications.show(
      errorNotificationTemplate({
        description: getUserFacingError(error, tCommon),
        title,
      }),
    );
  };

  const handleAddDevice = async () => {
    try {
      setIsChecking(true);
      const stepped = await ensureFreshIdentity({ purpose: "create_carddav_device" });
      if (stepped === "fresh") {
        setStep("name");
      }
    } catch (error) {
      showError(t("CreateErrorTitle"), error);
    } finally {
      setIsChecking(false);
    }
  };

  /** The platform tabs need more width than the steps before them. */
  const showReveal = () => {
    modals.updateModal({ modalId, size: "lg" });
    setStep("reveal");
  };

  const handleCreate = async () => {
    if (trimmedName.length === 0 || isBlocking) {
      return;
    }
    try {
      setIsMinting(true);
      const stepUpToken = await mintStepUpNonce();
      const created = await createMutation.mutateAsync({ name: trimmedName, stepUpToken });
      setCredentials(created.credentials);
      setTarget({ baseline: null, id: created.device.id, name: created.device.name });
      showReveal();
    } catch (error) {
      showError(t("CreateErrorTitle"), error);
    } finally {
      setIsMinting(false);
    }
  };

  const handleRotate = async () => {
    if (!rotateDevice || isBlocking) {
      return;
    }
    try {
      setIsMinting(true);
      const stepUpToken = await mintStepUpNonce();
      const rotated = await rotateMutation.mutateAsync({ id: rotateDevice.id, stepUpToken });
      setCredentials(rotated.credentials);
      setTarget({
        baseline: rotated.device.lastSyncedAt,
        id: rotated.device.id,
        name: rotated.device.name,
      });
      showReveal();
    } catch (error) {
      showError(t("RotateErrorTitle"), error);
    } finally {
      setIsMinting(false);
    }
  };

  const handleContinue = () => {
    setCredentials(null);
    setStep("waiting");
  };

  if (step === "about") {
    return (
      <CardDavAboutStep
        isChecking={isChecking}
        onClose={closeModal}
        onContinue={() => detachPromise(handleAddDevice())}
      />
    );
  }

  if (step === "name") {
    return (
      <Stack gap="md">
        <Text size="sm">{t("NameStepDescription")}</Text>
        <TextInput
          autoFocus
          data-autofocus
          disabled={isBlocking}
          label={t("NameField")}
          maxLength={CARDDAV_LIMITS.deviceNameMaxLength}
          onChange={(event) => setName(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              detachPromise(handleCreate());
            }
          }}
          placeholder={t("NamePlaceholder")}
          required
          value={name}
          withAsterisk={false}
        />
        <ModalFooter
          actionDisabled={trimmedName.length === 0 || isBlocking}
          actionLabel={t("CreateButton")}
          actionLoading={isBlocking}
          cancelLabel={tApiKeys("Cancel")}
          onAction={() => detachPromise(handleCreate())}
          onCancel={closeModal}
        />
      </Stack>
    );
  }

  if (step === "rotate" && rotateDevice) {
    return (
      <Stack gap="md">
        <Text fw={600}>{rotateDevice.name}</Text>
        <Text size="sm">{t("RotateDescription")}</Text>
        <ModalFooter
          actionLabel={t("RotateConfirm")}
          actionLoading={isBlocking}
          cancelLabel={tApiKeys("Cancel")}
          onAction={() => detachPromise(handleRotate())}
          onCancel={closeModal}
        />
      </Stack>
    );
  }

  if (step === "reveal" && credentials) {
    return <CardDavRevealStep credentials={credentials} onContinue={handleContinue} />;
  }

  if (step === "waiting" && target) {
    return (
      <CardDavWaitingStep
        baseline={target.baseline}
        deviceId={target.id}
        deviceName={target.name}
        onDone={closeModal}
      />
    );
  }

  return null;
}
