"use client";

import { ColorSwatch, Input, isLightColor, Popover } from "@mantine/core";
import { IconCheck } from "@tabler/icons-react";
import { cn } from "cn";
import type { FocusEvent } from "react";
import { useTagsSettingsTranslations } from "@/lib/i18n/generated/hooks";
import { CustomColorFields } from "./CustomColorFields";
import classes from "./TagColorField.module.css";
import { TAG_COLORS } from "./tagColors";

/** A custom color lighter than this gets a black check. */
const LIGHT_COLOR = 0.6;

/**
 * Escape closes the picker, not the dialog below it. The dialog listens on the window first, and
 * this attribute is how Mantine lets a part of a dialog keep the key for itself.
 */
function keepEscape(event: FocusEvent<HTMLElement>) {
  event.target.dataset["mantineStopPropagation"] = "true";
}

interface TagColorFieldProps {
  /** The color from the picker. It stays in the wheel while another color is selected. */
  customColor: string | null;
  disabled: boolean;
  isPickerOpen: boolean;
  onChange: (color: string) => void;
  onCustomColorChange: (color: string) => void;
  onPickerChange: (isOpen: boolean) => void;
  value: string;
}

/** Thirteen colors, then a color wheel that opens the color picker. */
export function TagColorField({
  customColor,
  disabled,
  isPickerOpen,
  onChange,
  onCustomColorChange,
  onPickerChange,
  value,
}: TagColorFieldProps) {
  const t = useTagsSettingsTranslations();
  const isCustom = customColor !== null && value === customColor;

  return (
    <Input.Wrapper label={t("ColorLabel")} labelElement="div">
      <fieldset aria-label={t("ColorLabel")} className={classes["grid"]}>
        {TAG_COLORS.map(({ name, value: color }) => {
          const isSelected = color === value;
          return (
            <ColorSwatch
              aria-label={t(`ColorNames.${name}`)}
              aria-pressed={isSelected}
              className={classes["swatch"] ?? ""}
              color={color}
              component="button"
              disabled={disabled}
              key={color}
              onClick={() => onChange(color)}
              style={{ "--swatch": color }}
              type="button"
              withShadow={false}
            >
              {isSelected ? <IconCheck color="white" size={20} stroke={3} /> : null}
            </ColorSwatch>
          );
        })}
        <Popover
          onChange={onPickerChange}
          opened={isPickerOpen}
          position="right"
          shadow="md"
          trapFocus
          width={280}
        >
          <Popover.Target>
            <ColorSwatch
              aria-label={t("CustomColorTitle")}
              aria-pressed={isCustom}
              className={cn(classes["swatch"], classes["wheel"])}
              classNames={{ colorOverlay: classes["wheelColor"] ?? "" }}
              color={customColor ?? "white"}
              component="button"
              data-custom={customColor ? true : undefined}
              disabled={disabled}
              onClick={() => onPickerChange(!isPickerOpen)}
              style={{ "--swatch": customColor ?? undefined }}
              type="button"
              withShadow={false}
            >
              {isCustom ? (
                <IconCheck
                  color={isLightColor(value, LIGHT_COLOR) ? "black" : "white"}
                  size={18}
                  stroke={3}
                />
              ) : null}
            </ColorSwatch>
          </Popover.Target>
          <Popover.Dropdown onFocusCapture={keepEscape} p="sm">
            <CustomColorFields color={customColor ?? value} onChange={onCustomColorChange} />
          </Popover.Dropdown>
        </Popover>
      </fieldset>
    </Input.Wrapper>
  );
}
