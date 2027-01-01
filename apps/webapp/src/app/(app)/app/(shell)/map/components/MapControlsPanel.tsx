"use client";

import type { ContactAddressFields } from "@bondery/schemas";
import { Group, SegmentedControl, Stack, Tooltip } from "@mantine/core";
import { IconHome, IconMapPin, IconSearch } from "@tabler/icons-react";
import { LocationLookupInput } from "@/components/shell/LocationLookupInput";
import { useFeature } from "@/hooks/useFeature";
import { useMapPageTranslations } from "@/lib/i18n/generated/hooks";
import { MAP_CHROME_Z_INDEX } from "../utils/mapConstants";
import type { MapView } from "../utils/types";
import classes from "./MapCanvas.module.css";

const styles = {
  search: classes["search"] ?? "",
  viewLabel: classes["viewLabel"] ?? "",
};

interface MapControlsPanelProps {
  locationQuery: string;
  onLocationQueryChange: (query: string) => void;
  onLocationSelect: (selected: ContactAddressFields) => void;
  onViewChange: (value: string) => void;
  view: MapView;
}

/** Location search with the view switcher below it, floating on the map. Full width on a phone. */
export function MapControlsPanel({
  locationQuery,
  onLocationQueryChange,
  onLocationSelect,
  onViewChange,
  view,
}: MapControlsPanelProps) {
  const t = useMapPageTranslations();
  const addressLookup = useFeature("address-lookup");

  return (
    <Stack
      gap="xs"
      left={{ base: 12, sm: "auto" }}
      pos="absolute"
      right={12}
      style={{ zIndex: MAP_CHROME_Z_INDEX }}
      top={12}
      w={{ base: "auto", sm: 320 }}
    >
      {/* Place search is the one control here that cannot degrade: without the geocoder a
            text field has nothing to search, so it goes rather than sits there inert. The view
            switcher and the map itself stay, since neither needs a key. */}
      {addressLookup.isAvailable ? (
        <div className={styles.search}>
          <LocationLookupInput
            ariaLabel={t("SearchLabel")}
            leftSection={<IconSearch size={18} />}
            onChange={onLocationQueryChange}
            onSuggestionSelect={onLocationSelect}
            placeholder={t("SearchPlaceholder")}
            radius="xl"
            size="md"
            value={locationQuery}
            variant="default"
          />
        </div>
      ) : null}
      <SegmentedControl
        classNames={{ label: styles.viewLabel }}
        data={[
          {
            label: (
              <Tooltip label={t("ViewLocationsTooltip")} openDelay={400}>
                <Group gap={6} justify="center" wrap="nowrap">
                  <IconMapPin size={14} />
                  <span>{t("ViewLocations")}</span>
                </Group>
              </Tooltip>
            ),
            value: "locations",
          },
          {
            label: (
              <Tooltip label={t("ViewAddressesTooltip")} openDelay={400}>
                <Group gap={6} justify="center" wrap="nowrap">
                  <IconHome size={14} />
                  <span>{t("ViewAddresses")}</span>
                </Group>
              </Tooltip>
            ),
            value: "addresses",
          },
        ]}
        fullWidth
        onChange={onViewChange}
        size="xs"
        style={{ boxShadow: "var(--mantine-shadow-sm)" }}
        value={view}
      />
    </Stack>
  );
}
