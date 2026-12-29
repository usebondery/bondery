"use client";

import { TileCardGrid } from "@bondery/mantine-next";
import { Stack } from "@mantine/core";
import { useMcpHashOpen } from "../../hooks/useMcpHashOpen";
import { ApiKeysBlock } from "../cards/ApiKeysBlock";
import { CardDavTile, McpTile } from "../cards/appTiles";

const APP_TILE_MIN_WIDTH = "17rem";

interface ConnectionsSectionProps {
  apiBaseUrl: string;
  /**
   * True when this page load is a revoke step-up return.
   * ReconfirmResume removes `action` before this section can read it.
   */
  suppressMcpHashOpen: boolean;
}

/** Apps and tools that read and change Bondery data. */
export function ConnectionsSection({ apiBaseUrl, suppressMcpHashOpen }: ConnectionsSectionProps) {
  useMcpHashOpen({ apiBaseUrl, suppressMcpHashOpen });

  return (
    <Stack gap="xl">
      <TileCardGrid minCardWidth={APP_TILE_MIN_WIDTH}>
        <McpTile apiBaseUrl={apiBaseUrl} />
        <CardDavTile />
      </TileCardGrid>
      <ApiKeysBlock apiBaseUrl={apiBaseUrl} />
    </Stack>
  );
}
