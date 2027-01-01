"use client";

import { TextInput } from "@mantine/core";
import { IconSearch } from "@tabler/icons-react";
import { type ReactElement, type Ref, useImperativeHandle, useState } from "react";

export interface SearchInputHandle {
  clear: () => void;
}

/**
 * Isolated search input that owns its own local state.
 * Keeping state here prevents the parent DataTable (and all its rows)
 * from re-rendering on every keystroke.
 */
export function SearchInput({
  initialValue,
  placeholder,
  onChange,
  loading,
  ref,
}: {
  initialValue: string;
  placeholder?: string;
  onChange: (value: string) => void;
  loading?: boolean;
  ref?: Ref<SearchInputHandle>;
}): ReactElement {
  const [value, setValue] = useState(initialValue);
  const change = (nextValue: string) => {
    setValue(nextValue);
    onChange(nextValue);
  };
  useImperativeHandle(ref, () => ({ clear: () => change("") }));
  return (
    <TextInput
      aria-label={placeholder}
      className="toolbarSearch"
      leftSection={<IconSearch size={16} />}
      loading={loading}
      onChange={(event) => change(event.currentTarget.value)}
      placeholder={placeholder}
      value={value}
    />
  );
}
