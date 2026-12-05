"use client";

import { Combobox, Input, ScrollArea, Stack, Text, useCombobox } from "@mantine/core";
import { IconSearch } from "@tabler/icons-react";
import type { CSSProperties, ReactNode } from "react";
import { useState } from "react";
import {
  SearchableComboboxTargetItem,
  type SearchableComboboxTargetItemProps,
} from "@/components/shared/searchableComboboxItem";
import classes from "./SearchableComboboxPicker.module.css";

const styles = {
  dropdown: classes["dropdown"] ?? "",
  optionsScroll: classes["optionsScroll"] ?? "",
};

const OPTIONS_MAX_HEIGHT = 240;

export { selectedComboboxOptionStyle } from "@/components/shared/searchableComboboxItem";

export type SearchableComboboxPickerRenderOptionsContext = {
  query: string;
  selectedValue: string;
};

export interface SearchableComboboxPickerProps {
  ariaLabel?: string;
  className?: string;
  description?: ReactNode;
  disabled?: boolean;
  /** Dropdown width. Defaults to the target width. */
  dropdownWidth?: number | string;
  label?: ReactNode;
  loading?: boolean;
  onBlur?: (value: string) => void;
  onChange?: (value: string) => void;
  onOptionSubmit?: (value: string) => void;
  renderOptions: (context: SearchableComboboxPickerRenderOptionsContext) => ReactNode;
  searchPlaceholder?: string;
  size?: "xs" | "sm" | "md" | "lg";
  style?: CSSProperties;
  targetFallback?: ReactNode;
  targetItem?: SearchableComboboxTargetItemProps;
  targetLeftSection?: ReactNode;
  value: string;
}

export function SearchableComboboxPicker({
  ariaLabel,
  className,
  description,
  disabled = false,
  dropdownWidth,
  label,
  loading = false,
  onBlur,
  onChange,
  onOptionSubmit,
  renderOptions,
  searchPlaceholder,
  size,
  style,
  targetFallback,
  targetItem,
  targetLeftSection,
  value,
}: SearchableComboboxPickerProps) {
  const [searchQuery, setSearchQuery] = useState("");

  const combobox = useCombobox({
    onDropdownClose: () => {
      combobox.resetSelectedOption();
      setSearchQuery("");
    },
    onDropdownOpen: () => {
      combobox.focusSearchInput();
      combobox.updateSelectedOptionIndex("active");
    },
  });

  const handleOptionSubmit = (next: string | null) => {
    if (!next) {
      return;
    }

    onChange?.(next);
    onOptionSubmit?.(next);
    combobox.closeDropdown();

    if (onBlur) {
      setTimeout(() => {
        onBlur(next);
      }, 100);
    }
  };

  const isTargetDisabled = disabled === true || loading === true;

  const targetBody = targetItem ? (
    <SearchableComboboxTargetItem {...targetItem} />
  ) : (
    (targetFallback ?? value)
  );

  const resolveValue2 = () => {
    if (description) {
      if (typeof description === "string") {
        return (
          <Text c="dimmed" size="xs">
            {description}
          </Text>
        );
      }
      return description;
    }
    return null;
  };
  const resolveValue = () => {
    if (label) {
      if (typeof label === "string") {
        return (
          <Text fw={500} size="sm">
            {label}
          </Text>
        );
      }
      return label;
    }
    return null;
  };
  return (
    <Stack className={className} gap={4} style={style}>
      {resolveValue()}
      {resolveValue2()}
      <Combobox
        onOptionSubmit={handleOptionSubmit}
        store={combobox}
        {...(dropdownWidth !== undefined ? { width: dropdownWidth } : {})}
      >
        <Combobox.Target>
          <Input
            aria-label={ariaLabel}
            component="button"
            disabled={isTargetDisabled}
            leftSection={targetLeftSection}
            onClick={() => {
              if (isTargetDisabled) {
                return;
              }

              combobox.toggleDropdown();
            }}
            pointer
            rightSection={<Combobox.Chevron />}
            rightSectionPointerEvents="none"
            size={size}
            styles={{
              input: {
                borderColor: combobox.dropdownOpened
                  ? "var(--mantine-primary-color-filled)"
                  : undefined,
              },
            }}
            type="button"
          >
            {targetBody}
          </Input>
        </Combobox.Target>

        <Combobox.Dropdown
          classNames={{ dropdown: styles.dropdown }}
          styles={{
            dropdown: {
              "--combobox-option-active-bg": "var(--mantine-color-branding-primary-filled-hover)",
            },
          }}
        >
          <Combobox.Search
            className="transform-none"
            leftSection={<IconSearch size={16} />}
            onChange={(event) => setSearchQuery(event.currentTarget.value)}
            placeholder={searchPlaceholder}
            value={searchQuery}
          />
          <Combobox.Options>
            <ScrollArea.Autosize
              className={styles.optionsScroll}
              mah={OPTIONS_MAX_HEIGHT}
              offsetScrollbars={false}
              scrollbars="y"
              type="scroll"
              w="100%"
            >
              {/* Build options only while open. A JSX child expression runs on every render
                  even though the closed dropdown is not mounted. */}
              {combobox.dropdownOpened
                ? renderOptions({ query: searchQuery, selectedValue: value })
                : null}
            </ScrollArea.Autosize>
          </Combobox.Options>
        </Combobox.Dropdown>
      </Combobox>
    </Stack>
  );
}

export { filterBySearchQuery, matchesSearchQuery } from "@bondery/helpers";
