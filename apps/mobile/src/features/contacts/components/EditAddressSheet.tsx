import {
  buildManualContactAddress,
  GEOCODE_SUGGEST_DEBOUNCE_MS,
  GEOCODE_SUGGEST_MIN_QUERY_LENGTH,
} from "@bondery/helpers/address";
import { detachPromise } from "@bondery/helpers/async";
import { CONTACT_ADDRESS_TYPE_OPTIONS } from "@bondery/helpers/contact";
import type {
  ContactAddressEntry,
  ContactAddressFields,
  ContactAddressType,
} from "@bondery/schemas";
import {
  type ContactAddressSheetOutput,
  contactAddressEntrySchema,
  contactAddressSheetSchema,
} from "@bondery/schemas";
import { FlashList } from "@shopify/flash-list";
import {
  IconCheck,
  IconMapPin,
  IconMapPinCheck,
  IconMapPinPlus,
  IconTrash,
} from "@tabler/icons-react-native";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Pressable } from "@/components/ui/Pressable";
import { useCommonTranslations, useContactAddressTranslations } from "@/lib/i18n/generated/hooks";
import { SheetSelectField, SheetTextField } from "../../../components/form";
import { Sheet, type SheetAction } from "../../../components/ui/Sheet";
import { fetchGeocodeSuggestions } from "../../../lib/api/client";
import { UI_TIMING_MS } from "../../../lib/config";
import { useSheetForm } from "../../../lib/forms/useSheetForm";
import { useSheetLocalAction } from "../../../lib/forms/useSheetLocalAction";
import { useSheetLocalSubmit } from "../../../lib/forms/useSheetLocalSubmit";
import type { NativeTextInputRef } from "../../../lib/native-host-refs";
import { syncEffectState } from "../../../lib/react/syncEffectState";
import { generateUuid } from "../../../lib/sync/ids";
import { firstNonEmpty, nonEmpty } from "../../../lib/text";
import { MOBILE_LAYOUT, MOBILE_TYPOGRAPHY } from "../../../theme/tokens";
import { useMobileThemeColors } from "../../../theme/useMobileThemeColors";
import { CountryFlag } from "./CountryFlag";

type SheetMode = "add" | "edit";

interface EditAddressSheetProps {
  initialEntry: ContactAddressEntry | null;
  mode: SheetMode;
  onCancel: () => void;
  onDelete?: () => void;
  onError?: (error: unknown) => void;
  onOpenChange: (open: boolean) => void;
  onPersist: (entry: ContactAddressEntry) => void;
  open: boolean;
}

const SUGGESTION_ROW_HEIGHT = 48;
const SUGGESTIONS_MAX_HEIGHT = 200;

type GeocodeStatus = "idle" | "loading" | "geocoded";

function buildAddressEntry(
  addressText: string,
  nickname: string,
  type: ContactAddressType,
  geocodedSuggestion: ContactAddressFields | null,
  initialEntry: ContactAddressEntry | null,
): ContactAddressEntry {
  const id = initialEntry?.id ?? generateUuid();
  const trimmedNickname = nickname.trim() || null;
  const timezone = initialEntry?.timezone ?? geocodedSuggestion?.timezone ?? null;

  if (!geocodedSuggestion) {
    return {
      ...buildManualContactAddress({
        label: trimmedNickname,
        timezone,
        type,
        value: addressText,
      }),
      id,
    };
  }

  const displayValue =
    firstNonEmpty(geocodedSuggestion.addressFormatted, geocodedSuggestion.value) ??
    addressText.trim();

  return {
    ...geocodedSuggestion,
    id,
    label: trimmedNickname,
    timezone,
    type,
    value: displayValue,
  };
}

function EditAddressSheet({
  open,
  mode,
  initialEntry,
  onOpenChange,
  onCancel,
  onPersist,
  onDelete,
  onError,
}: EditAddressSheetProps) {
  const tCommon = useCommonTranslations();
  const tContactAddress = useContactAddressTranslations();
  const colors = useMobileThemeColors();
  const inputRef = useRef<NativeTextInputRef>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const activeQueryRef = useRef<string | null>(null);
  const {
    control,
    setValue,
    handleSubmit,
    formState: { isValid },
  } = useSheetForm({
    getDefaultValues: () => {
      const entry = initialEntry;
      return {
        label: entry?.label ?? "",
        type: entry?.type ?? "home",
        value: entry?.addressFormatted ?? entry?.value ?? "",
      };
    },
    mode: "onChange",
    open,
    schema: contactAddressSheetSchema,
  });

  const [suggestions, setSuggestions] = useState<ContactAddressFields[]>([]);
  const [geocodeStatus, setGeocodeStatus] = useState<GeocodeStatus>("idle");
  const [geocodedSuggestion, setGeocodedSuggestion] = useState<ContactAddressFields | null>(null);

  function invalidateSuggestionsFetch() {
    activeQueryRef.current = null;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
  }

  useEffect(() => {
    if (!open) {
      activeQueryRef.current = null;
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
      return;
    }

    const entry = initialEntry;
    syncEffectState(() => {
      setSuggestions([]);
      setGeocodeStatus(
        entry?.latitude !== null && entry?.latitude !== undefined ? "geocoded" : "idle",
      );
      setGeocodedSuggestion(null);
    });
  }, [open, initialEntry]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const timer = setTimeout(() => {
      inputRef.current?.focus();
    }, UI_TIMING_MS.sheetFocusDelay);

    return () => clearTimeout(timer);
  }, [open]);

  async function fetchSuggestions(query: string) {
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      setGeocodeStatus("loading");
      const results = await fetchGeocodeSuggestions(query, "address", controller.signal);
      const isStale = activeQueryRef.current !== query;
      if (isStale) {
        return;
      }
      setSuggestions(results);
      setGeocodeStatus("idle");
    } catch (error) {
      const isAbort =
        controller.signal.aborted || (error instanceof Error && error.name === "AbortError");
      if (isAbort || activeQueryRef.current !== query) {
        return;
      }
      setSuggestions([]);
      setGeocodeStatus("idle");
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  }

  function handleAddressChange(text: string) {
    const trimmed = text.trim();
    setGeocodedSuggestion(null);
    setGeocodeStatus("idle");
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    activeQueryRef.current = null;

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }

    if (trimmed.length < GEOCODE_SUGGEST_MIN_QUERY_LENGTH) {
      setSuggestions([]);
      return;
    }

    debounceRef.current = setTimeout(() => {
      activeQueryRef.current = trimmed;
      detachPromise(fetchSuggestions(trimmed));
    }, GEOCODE_SUGGEST_DEBOUNCE_MS);
  }

  function handleSelectSuggestion(suggestion: ContactAddressFields) {
    invalidateSuggestionsFetch();
    setValue("value", nonEmpty(suggestion.addressFormatted) ?? suggestion.value, {
      shouldDirty: true,
      shouldValidate: true,
    });
    setGeocodedSuggestion(suggestion);
    setGeocodeStatus("geocoded");
    setSuggestions([]);

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
  }

  function renderSuggestionItem({ item, index }: { item: ContactAddressFields; index: number }) {
    return (
      <Pressable
        onPress={() => handleSelectSuggestion(item)}
        style={({ pressed }) => [
          styles.suggestionItem,
          index < suggestions.length - 1 && {
            borderBottomColor: colors.border,
            borderBottomWidth: StyleSheet.hairlineWidth,
          },
          pressed && { backgroundColor: colors.surfacePressed },
        ]}
      >
        <CountryFlag countryCode={item.addressCountryCode} />
        <Text numberOfLines={2} style={[styles.suggestionText, { color: colors.textPrimary }]}>
          {nonEmpty(item.addressFormatted) ?? item.value}
        </Text>
      </Pressable>
    );
  }

  const suggestionsListHeight = Math.min(
    suggestions.length * SUGGESTION_ROW_HEIGHT,
    SUGGESTIONS_MAX_HEIGHT,
  );

  function handleCloseSheet() {
    onOpenChange(false);
  }

  function performSave(values: ContactAddressSheetOutput) {
    const entry = buildAddressEntry(
      values.value,
      values.label ?? "",
      values.type,
      geocodedSuggestion,
      initialEntry,
    );
    const parsedEntry = contactAddressEntrySchema.parse(entry);
    onPersist(parsedEntry);
    return parsedEntry;
  }

  const { isSubmitting, submit } = useSheetLocalSubmit(handleSubmit, {
    onClose: handleCloseSheet,
    onError,
    perform: performSave,
  });

  const { isSubmitting: isDeleting, submit: submitDelete } = useSheetLocalAction({
    onClose: handleCloseSheet,
    onError,
    perform: () => {
      if (!onDelete) {
        throw new Error("Delete handler missing");
      }
      onDelete();
    },
  });

  const isBusy = isSubmitting || isDeleting;
  const canSubmit = isValid && !isBusy;

  const typeOptions = CONTACT_ADDRESS_TYPE_OPTIONS.map((option) => {
    const resolveLabel = () => {
      if (option.value === "work") {
        return tContactAddress("TypeWork");
      }
      if (option.value === "other") {
        return tContactAddress("TypeOther");
      }
      return tContactAddress("TypeHome");
    };
    return {
      label: resolveLabel(),
      leftSection: <Text style={styles.typeEmoji}>{option.emoji}</Text>,
      value: option.value,
    };
  });

  const resolveGeocodeTrailingIcon = () => {
    if (geocodeStatus === "loading") {
      return <ActivityIndicator color={colors.textMuted} size="small" />;
    }
    if (geocodeStatus === "geocoded") {
      return <IconMapPinCheck size={18} stroke={colors.primary} />;
    }
    return null;
  };
  const geocodeTrailingIcon = resolveGeocodeTrailingIcon();

  const primaryAction: SheetAction = {
    disabled: !canSubmit,
    icon:
      mode === "add" ? (
        <IconMapPinPlus size={16} stroke={colors.textOnPrimary} />
      ) : (
        <IconCheck size={16} stroke={colors.textOnPrimary} />
      ),
    label:
      mode === "add" ? tContactAddress("AddAddressAction") : tContactAddress("SaveAddressAction"),
    loading: isSubmitting,
    loadingText: tCommon("feedback.saving"),
    onPress: submit,
    tone: "primary",
    variant: "filled",
  };

  const actions: [SheetAction] | [SheetAction, SheetAction] =
    mode === "edit" && onDelete
      ? [
          {
            disabled: isBusy,
            icon: <IconTrash size={16} stroke={colors.textOnPrimary} />,
            label: tContactAddress("DeleteAction"),
            loading: isDeleting,
            loadingText: tCommon("feedback.deleting"),
            onPress: submitDelete,
            tone: "danger",
            variant: "filled",
          },
          primaryAction,
        ]
      : [primaryAction];

  return (
    <Sheet
      actions={actions}
      isBusy={isBusy}
      onClose={onCancel}
      opened={open}
      title={
        mode === "add" ? tContactAddress("AddAddressTitle") : tContactAddress("EditAddressTitle")
      }
    >
      <SheetTextField
        autoCapitalize="words"
        autoCorrect={false}
        control={control as never}
        editable={!isBusy}
        enterKeyHint="search"
        inputRef={inputRef}
        leadingIcon={<IconMapPin size={16} stroke={colors.iconSecondary} />}
        name="value"
        onFieldChange={handleAddressChange}
        placeholder={tContactAddress("LookupPlaceholder")}
        returnKeyType="search"
        rightSection={geocodeTrailingIcon}
      />

      {suggestions.length > 0 ? (
        <View
          style={[
            styles.suggestionsContainer,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              height: suggestionsListHeight,
            },
          ]}
        >
          <FlashList
            data={suggestions}
            keyboardShouldPersistTaps="handled"
            keyExtractor={(item, index) => `${item.value}-${index}`}
            nestedScrollEnabled
            renderItem={renderSuggestionItem}
          />
        </View>
      ) : null}

      <SheetTextField
        autoCapitalize="words"
        autoCorrect={false}
        control={control as never}
        editable={!isBusy}
        maxLength={64}
        name="label"
        placeholder={tContactAddress("LabelFieldPlaceholder")}
      />

      <SheetSelectField
        control={control as never}
        label={tContactAddress("TypeLabel")}
        name="type"
        options={typeOptions}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  suggestionIcon: {
    flexShrink: 0,
    marginTop: 2,
  },
  suggestionItem: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  suggestionsContainer: {
    borderRadius: MOBILE_LAYOUT.borderRadius.control,
    borderWidth: 1,
    overflow: "hidden",
  },
  suggestionText: {
    flex: 1,
    fontSize: MOBILE_TYPOGRAPHY.fontSize.body,
    lineHeight: 20,
  },
  typeEmoji: {
    fontSize: 16,
  },
});

export { EditAddressSheet };
