"use client";

import { ColorInput, ColorPicker, ColorSwatch, Stack } from "@mantine/core";
import { useState } from "react";
import { useTagsSettingsTranslations } from "@/lib/i18n/generated/hooks";
import { parseColorCode } from "./tagColors";

interface CustomColorFieldsProps {
  color: string;
  /** Gets `#rrggbb`. It does not run while the code is not complete. */
  onChange: (color: string) => void;
  onValidChange?: (isValid: boolean) => void;
}

/** The color picker and a field that takes a HEX, RGB or HSL code. */
export function CustomColorFields({ color, onChange, onValidChange }: CustomColorFieldsProps) {
  const t = useTagsSettingsTranslations();
  const [code, setCode] = useState(color);
  const isValid = parseColorCode(code) !== null;

  const handleCodeChange = (next: string) => {
    setCode(next);
    const parsed = parseColorCode(next);
    onValidChange?.(parsed !== null);
    if (parsed) {
      onChange(parsed);
    }
  };

  return (
    <Stack gap="md">
      <ColorPicker format="hex" fullWidth onChange={handleCodeChange} size="lg" value={color} />
      <ColorInput
        description={isValid ? t("ColorCodeHint") : undefined}
        error={
          isValid ? undefined : t("ColorCodeError", { hex: "#8a6d3b", rgb: "rgb(138, 109, 59)" })
        }
        // Mantine would put back the last code that it knows, and it does not know all of ours.
        fixOnBlur={false}
        label={t("ColorCodeLabel")}
        leftSection={<ColorSwatch color={color} size={20} withShadow={false} />}
        onChange={handleCodeChange}
        value={code}
        withPicker={false}
      />
    </Stack>
  );
}
