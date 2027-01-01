"use client";

import { ModalFooter } from "@bondery/mantine-next";
import { Stack } from "@mantine/core";
import { IconArrowLeft } from "@tabler/icons-react";
import { useState } from "react";
import { useCommonTranslations, useTagsSettingsTranslations } from "@/lib/i18n/generated/hooks";
import { CustomColorFields } from "./CustomColorFields";
import { TagPreview } from "./TagPreview";

interface CustomColorStepProps {
  initialColor: string;
  label: string;
  onBack: () => void;
  onUse: (color: string) => void;
}

/** The color picker as a step of the phone sheet. The tag changes only with "Use this color". */
export function CustomColorStep({ initialColor, label, onBack, onUse }: CustomColorStepProps) {
  const t = useTagsSettingsTranslations();
  const tCommon = useCommonTranslations();
  const [color, setColor] = useState(initialColor);
  const [isValid, setIsValid] = useState(true);
  return (
    <Stack gap="md">
      <TagPreview color={color} label={label} />
      <CustomColorFields color={color} onChange={setColor} onValidChange={setIsValid} />
      <ModalFooter
        actionDisabled={!isValid}
        actionLabel={t("UseColorButton")}
        backLabel={tCommon("actions.back")}
        backLeftSection={<IconArrowLeft size={16} />}
        onAction={() => onUse(color)}
        onBack={onBack}
      />
    </Stack>
  );
}
