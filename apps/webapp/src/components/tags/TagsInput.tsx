"use client";

import {
  Box,
  type BoxProps,
  Combobox,
  Group,
  PillsInput,
  ScrollArea,
  Text,
  Tooltip,
  useCombobox,
} from "@mantine/core";
import { type ReactNode, useState } from "react";
import { TagPill } from "@/components/tags/TagPill";
import { useTagsInputTranslations } from "@/lib/i18n/generated/hooks";
import "./TagsInput.css";

interface TagsInputProps {
  label: string;
  /** Icon inside the field, before the pills. */
  leftSection?: ReactNode;
  nothingFoundMessage?: string;
  onRemove: (tagId: string) => void;
  /** Return false when the tag was not accepted. The field then keeps its search text. */
  onSelect: (tag: TagsInputTag) => boolean | undefined;
  placeholder?: string;
  selected: TagsInputTag[];
  tags: TagsInputTag[];
  w?: BoxProps["w"];
  /** Keep the option list inside a parent popover. */
  withinPortal?: boolean;
}

/**
 * Pill field for workspace tags.
 * Selected tags render as pills. The dropdown offers the remaining tags.
 */
function appliedPillBorder(color: string | null | undefined): string {
  const borderColor = color ? `${color}66` : "var(--mantine-color-gray-4)";
  return `1px solid ${borderColor}`;
}

export interface TagsInputTag {
  color?: string | null;
  id: string;
  label: string;
}

export function TagsInput({
  label,
  leftSection,
  nothingFoundMessage,
  onRemove,
  onSelect,
  placeholder,
  selected,
  tags,
  w,
  withinPortal = true,
}: TagsInputProps) {
  const t = useTagsInputTranslations();
  const [search, setSearch] = useState("");
  const combobox = useCombobox({
    onDropdownClose: () => combobox.resetSelectedOption(),
    onDropdownOpen: () => combobox.updateSelectedOptionIndex("active"),
  });

  const selectedIds = new Set(selected.map((tag) => tag.id));
  const normalizedSearch = search.toLowerCase().trim();

  const exactAppliedMatch =
    normalizedSearch.length > 0
      ? selected.find((tag) => tag.label.toLowerCase().trim() === normalizedSearch)
      : undefined;

  const filteredOptions = tags.filter(
    (tag) => !selectedIds.has(tag.id) && tag.label.toLowerCase().trim().includes(normalizedSearch),
  );

  const acceptTag = (tag: TagsInputTag) => {
    if (onSelect(tag) === false) {
      return;
    }
    setSearch("");
    combobox.openDropdown();
    combobox.updateSelectedOptionIndex("active");
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!combobox.dropdownOpened) {
        event.preventDefault();
        combobox.openDropdown();
        combobox.updateSelectedOptionIndex("active");
      }
      return;
    }

    if (event.key === "ArrowRight") {
      event.preventDefault();
      if (!combobox.dropdownOpened) {
        combobox.openDropdown();
        combobox.updateSelectedOptionIndex("active");
      } else {
        (combobox as unknown as { selectNextOption: () => void }).selectNextOption();
      }
      return;
    }

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      if (!combobox.dropdownOpened) {
        combobox.openDropdown();
        combobox.updateSelectedOptionIndex("active");
      } else {
        (combobox as unknown as { selectPreviousOption: () => void }).selectPreviousOption();
      }
      return;
    }

    if (event.key === "Backspace" && !search.trim() && selected.length > 0) {
      event.preventDefault();
      const lastTag = selected.at(-1);
      if (lastTag) {
        onRemove(lastTag.id);
      }
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
    }
  };

  const showEmptyMessage =
    Boolean(nothingFoundMessage) && !exactAppliedMatch && filteredOptions.length === 0;

  return (
    <Combobox
      onOptionSubmit={(value) => {
        const tag = tags.find((item) => item.id === value);
        if (tag) {
          acceptTag(tag);
        }
      }}
      store={combobox}
      withinPortal={withinPortal}
    >
      <Combobox.DropdownTarget>
        <PillsInput
          label={
            <Text fw={500} mb={4} size="sm">
              {label}
            </Text>
          }
          leftSection={leftSection}
          onClick={() => combobox.openDropdown()}
          onFocus={() => combobox.openDropdown()}
          w={w}
        >
          <Group gap="xs" wrap="wrap">
            {selected.map((tag) => (
              <TagPill
                clearable
                color={tag.color}
                key={tag.id}
                label={tag.label}
                onRemove={() => onRemove(tag.id)}
                preventInputBlur
                removeTooltipLabel={t("RemoveTagTooltip")}
                showAddIcon={false}
              />
            ))}

            <Combobox.EventsTarget>
              <PillsInput.Field
                onBlur={() => combobox.closeDropdown()}
                onChange={(event) => {
                  setSearch(event.currentTarget.value);
                  combobox.updateSelectedOptionIndex();
                  combobox.openDropdown();
                }}
                onKeyDown={handleKeyDown}
                placeholder={selected.length === 0 ? placeholder : undefined}
                value={search}
              />
            </Combobox.EventsTarget>
          </Group>
        </PillsInput>
      </Combobox.DropdownTarget>

      <Combobox.Dropdown>
        <ScrollArea.Autosize mah={220} type="scroll">
          <Combobox.Options>
            <Group gap="xs" p="xs" wrap="wrap">
              {exactAppliedMatch ? (
                <Box key={`applied-${exactAppliedMatch.id}`}>
                  <Combobox.Option
                    className="tags-input-combobox-option"
                    disabled
                    style={{ background: "transparent", padding: 0 }}
                    value={`__applied__${exactAppliedMatch.id}`}
                  >
                    <Tooltip label={t("TagAlreadyAppliedTooltip")}>
                      <Box
                        className="tags-input-option-pill"
                        style={{
                          backgroundColor: exactAppliedMatch.color
                            ? `${exactAppliedMatch.color}1a`
                            : "var(--mantine-color-gray-0)",
                          border: appliedPillBorder(exactAppliedMatch.color),
                          borderRadius: 999,
                          padding: "4px 10px",
                        }}
                      >
                        <Text c={exactAppliedMatch.color || undefined} fw={500} size="xs">
                          {exactAppliedMatch.label}
                        </Text>
                      </Box>
                    </Tooltip>
                  </Combobox.Option>
                </Box>
              ) : null}

              {filteredOptions.map((tag) => (
                <Box key={tag.id}>
                  <Combobox.Option
                    className="tags-input-combobox-option"
                    style={{ background: "transparent", padding: 0 }}
                    value={tag.id}
                  >
                    <TagPill
                      className="tags-input-option-pill"
                      color={tag.color}
                      label={tag.label}
                      preventInputBlur
                      showAddIcon={true}
                      tooltipLabel={t("AddTagTooltip")}
                    />
                  </Combobox.Option>
                </Box>
              ))}

              {showEmptyMessage ? (
                <Text c="dimmed" size="sm">
                  {nothingFoundMessage}
                </Text>
              ) : null}
            </Group>
          </Combobox.Options>
        </ScrollArea.Autosize>
      </Combobox.Dropdown>
    </Combobox>
  );
}
