"use client";

import type { ContactAddressEntry } from "@bondery/schemas";
import { Box, Flex, Group, Paper, SegmentedControl, Tooltip } from "@mantine/core";
import { IconHome, IconMapPin, IconSearch } from "@tabler/icons-react";
import { LocationLookupInput } from "@/components/shell/LocationLookupInput";
import { useFeature } from "@/hooks/useFeature";
import { useMapPageTranslations } from "@/lib/i18n/generated/hooks";
import { MAP_CHROME_Z_INDEX } from "../utils/mapConstants";
import type { MapView } from "../utils/types";

interface MapControlsPanelProps {
  locationQuery: string;
  onLocationQueryChange: (query: string) => void;
  onLocationSelect: (selected: ContactAddressEntry) => void;
  onViewChange: (value: string) => void;
  view: MapView;
}

/** Floating panel across the top of the map: view switcher and location search. */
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
    <Paper
      left={12}
      p="xs"
      pos="absolute"
      radius="md"
      right={12}
      shadow="sm"
      style={{ zIndex: MAP_CHROME_Z_INDEX }}
      top={12}
    >
      <Flex
        align={{ base: "stretch", sm: "center" }}
        direction={{ base: "column", sm: "row" }}
        gap="xs"
      >
        <SegmentedControl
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
          flex={addressLookup.isAvailable ? "none" : 1}
          onChange={onViewChange}
          value={view}
        />
        {/* Place search is the one control here that cannot degrade: without the geocoder a
            text field has nothing to search, so it goes rather than sits there inert. The view
            switcher and the map itself stay, since neither needs a key. */}
        {addressLookup.isAvailable ? (
          <Box flex={1}>
            <LocationLookupInput
              ariaLabel={t("SearchLabel")}
              leftSection={<IconSearch size={16} />}
              onChange={onLocationQueryChange}
              onSuggestionSelect={onLocationSelect}
              placeholder={t("SearchPlaceholder")}
              value={locationQuery}
            />
          </Box>
        ) : null}
      </Flex>
    </Paper>
  );
}
