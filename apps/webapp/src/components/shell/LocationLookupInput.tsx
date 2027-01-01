"use client";

import { GEOCODE_SUGGEST_MIN_QUERY_LENGTH } from "@bondery/helpers/address";
import { detachPromise } from "@bondery/helpers/async";
import {
  geocodeSuggestionDisplayKey,
  geocodeSuggestionDisplayLabel,
} from "@bondery/helpers/geocode";
import type { ContactAddressFields } from "@bondery/schemas";
import { Autocomplete, Group, type InputProps, TextInput } from "@mantine/core";
import { IconCompass } from "@tabler/icons-react";
import { cn } from "cn";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useFeature } from "@/hooks/useFeature";
import { fetchGeocodeSuggestions } from "@/lib/api/geocode";
import { DEBOUNCE_MS } from "@/lib/platform/config";

const A_Z_2 = /^[a-z]{2}$/u;

interface LocationLookupInputProps {
  ariaLabel?: string;
  disabled?: boolean;
  /** Takes the focus when the modal around it opens. */
  hasAutofocus?: boolean;
  label?: string;
  /** Defaults to compass. Pass a magnifying glass for map/search chrome. */
  leftSection?: ReactNode;
  /** "place" shows only city/region/country suggestions (e.g. for a person's LinkedIn-style location field).
   *  "address" (default) also includes streets and full addresses. */
  mode?: "place" | "address";
  onBlur?: () => void;
  onChange: (value: string) => void;
  onSuggestionSelect: (item: ContactAddressFields) => void;
  placeholder?: string;
  radius?: InputProps["radius"];
  size?: InputProps["size"];
  style?: React.CSSProperties;
  value: string;
  variant?: InputProps["variant"];
}

function flagIconClass(code: string): string {
  return `fi-${code}`;
}

function getSuggestionCountryFlag(entry: ContactAddressFields): string {
  const iso = entry.addressCountryCode?.toLowerCase();
  return iso && iso.length === 2 ? iso : "aq";
}

/**
 * Extracts a 2-letter ISO country code from a formatted location label
 * produced by {@link formatPlaceLabel} (e.g. "Ann Arbor, Michigan, US" → "us").
 * Returns `null` when the last segment isn't a valid-looking country code.
 */
function extractCountryCodeFromLabel(label: string): string | null {
  const lastSegment = label.split(",").pop()?.trim().toLowerCase();
  return lastSegment && A_Z_2.test(lastSegment) ? lastSegment : null;
}

/**
 * An address field with no suggestions, for a deployment with no Mapy key.
 *
 * `maps` is the ADR's model `degraded` feature: the base control stays and the enhanced part
 * goes. A user types an address by hand and it saves with no coordinates, which is why the
 * suggestion dropdown can be dropped without taking the field with it.
 *
 * The flag still shows, because it is read from the value already stored rather than from a
 * suggestion. Existing coordinates and addresses stay readable. See ADR 0038 section 9.
 */
function PlainLocationInput({
  label,
  placeholder,
  value,
  disabled,
  ariaLabel,
  hasAutofocus,
  leftSection,
  radius,
  size,
  style,
  variant,
  onChange,
  onBlur,
}: LocationLookupInputProps) {
  const countryCode = extractCountryCodeFromLabel(value);

  return (
    <TextInput
      aria-label={ariaLabel}
      data-autofocus={hasAutofocus ? true : undefined}
      disabled={disabled}
      label={label}
      leftSection={leftSection ?? <IconCompass size={16} />}
      onBlur={onBlur}
      onChange={(event) => onChange(event.currentTarget.value)}
      placeholder={placeholder}
      radius={radius}
      rightSection={
        countryCode ? (
          <span className={cn("fi", flagIconClass(countryCode))} style={{ width: 18 }} />
        ) : undefined
      }
      rightSectionPointerEvents="none"
      size={size}
      style={style}
      value={value}
      variant={variant}
    />
  );
}

function AddressSuggestionInput({
  label,
  placeholder,
  value,
  disabled,
  ariaLabel,
  hasAutofocus,
  leftSection,
  radius,
  size,
  style,
  variant,
  mode = "address",
  onChange,
  onSuggestionSelect,
  onBlur,
}: LocationLookupInputProps) {
  const [options, setOptions] = useState<Array<{ label: string; value: string }>>([]);
  const [selectedFlag, setSelectedFlag] = useState<string | null>(() =>
    extractCountryCodeFromLabel(value),
  );
  const [loading, setLoading] = useState(false);
  const suggestionsByKeyRef = useRef<Record<string, ContactAddressFields>>({});
  const optionFlagByKeyRef = useRef<Record<string, string>>({});
  const optionTextByKeyRef = useRef<Record<string, string>>({});
  const optionFlagByLabelRef = useRef<Record<string, string>>({});
  /** Tracks whether the user has actively changed the input value. */
  const userHasTypedRef = useRef<boolean>(false);
  const activeQueryRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Sync the flag when value changes externally (e.g. after enrichment invalidates contact data)
  useEffect(() => {
    if (!userHasTypedRef.current) {
      setSelectedFlag(extractCountryCodeFromLabel(value));
    }
  }, [value]);

  useEffect(() => {
    // Skip the initial API call when the component mounts with a pre-populated value.
    // Only start fetching suggestions after the user types.
    if (!userHasTypedRef.current) {
      return;
    }

    const timeoutId = setTimeout(() => {
      const text = value.trim();
      if (text.length < GEOCODE_SUGGEST_MIN_QUERY_LENGTH) {
        setOptions([]);
        suggestionsByKeyRef.current = {};
        optionFlagByKeyRef.current = {};
        optionFlagByLabelRef.current = {};
        optionTextByKeyRef.current = {};
        return;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      activeQueryRef.current = text;

      detachPromise(
        (async () => {
          setLoading(true);
          try {
            const items = await fetchGeocodeSuggestions(text, mode, controller.signal);
            if (activeQueryRef.current !== text) {
              return;
            }

            const dictionary: Record<string, ContactAddressFields> = {};
            const flags: Record<string, string> = {};
            const flagsByLabel: Record<string, string> = {};
            const textsByKey: Record<string, string> = {};
            const labels: Array<{ label: string; value: string }> = [];
            const seen = new Set<string>();

            for (const item of items) {
              const displayLabel = geocodeSuggestionDisplayLabel(item);
              const key = geocodeSuggestionDisplayKey(item);
              if (seen.has(key)) {
                continue;
              }
              seen.add(key);
              const flag = getSuggestionCountryFlag(item);
              dictionary[key] = item;
              flags[key] = flag;
              flagsByLabel[displayLabel] ??= flag;
              textsByKey[key] = displayLabel;
              labels.push({ label: displayLabel, value: key });
            }

            suggestionsByKeyRef.current = dictionary;
            optionFlagByKeyRef.current = flags;
            optionFlagByLabelRef.current = flagsByLabel;
            optionTextByKeyRef.current = textsByKey;
            setOptions(labels);
          } catch (error) {
            if (error instanceof Error && error.name === "AbortError") {
              return;
            }
            if (activeQueryRef.current === text) {
              setOptions([]);
              suggestionsByKeyRef.current = {};
              optionFlagByKeyRef.current = {};
              optionFlagByLabelRef.current = {};
              optionTextByKeyRef.current = {};
            }
          } finally {
            if (activeQueryRef.current === text) {
              setLoading(false);
            }
            if (abortControllerRef.current === controller) {
              abortControllerRef.current = null;
            }
          }
        })(),
      );
    }, DEBOUNCE_MS.locationSuggest);

    return () => {
      clearTimeout(timeoutId);
      abortControllerRef.current?.abort();
    };
  }, [value, mode]);

  return (
    <Autocomplete
      aria-label={ariaLabel}
      data={options}
      data-autofocus={hasAutofocus ? true : undefined}
      disabled={disabled}
      filter={({ options: inputOptions }) => inputOptions}
      label={label}
      leftSection={leftSection ?? <IconCompass size={16} />}
      loading={loading}
      onBlur={onBlur}
      onChange={(v) => {
        userHasTypedRef.current = true;
        onChange(v);
        setSelectedFlag(optionFlagByLabelRef.current[v] ?? null);
      }}
      onOptionSubmit={(selectedKey) => {
        const selected = suggestionsByKeyRef.current[selectedKey];
        if (!selected) {
          return;
        }

        onChange(geocodeSuggestionDisplayLabel(selected));
        setSelectedFlag(optionFlagByKeyRef.current[selectedKey] ?? null);
        onSuggestionSelect(selected);
      }}
      placeholder={placeholder}
      radius={radius}
      renderOption={({ option }) => (
        <Group gap="xs" wrap="nowrap">
          <span
            className={cn("fi", flagIconClass(optionFlagByKeyRef.current[option.value] || "aq"))}
            style={{ flexShrink: 0, width: 18 }}
          />
          <span>{optionTextByKeyRef.current[option.value] ?? option.value}</span>
        </Group>
      )}
      rightSection={
        selectedFlag ? (
          <span className={cn("fi", flagIconClass(selectedFlag))} style={{ width: 18 }} />
        ) : undefined
      }
      rightSectionPointerEvents="none"
      size={size}
      style={style}
      value={value}
      variant={variant}
    />
  );
}

/**
 * The one address and place field in the webapp.
 *
 * It asks `useFeature("address-lookup")` once, here, so no call site has to know whether this deployment
 * can geocode. The two variants are separate components rather than one with a guarded effect,
 * so the suggestion machinery does not run at all when there is nothing to ask.
 */
export function LocationLookupInput(props: LocationLookupInputProps) {
  const { isAvailable } = useFeature("address-lookup");

  return isAvailable ? <AddressSuggestionInput {...props} /> : <PlainLocationInput {...props} />;
}

// Re-export for consumers that need stable suggestion keys
export {
  geocodeSuggestionDisplayKey,
  geocodeSuggestionDisplayLabel,
} from "@bondery/helpers/geocode";
