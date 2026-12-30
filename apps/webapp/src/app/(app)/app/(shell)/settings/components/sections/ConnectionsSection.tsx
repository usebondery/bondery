"use client";

import { Stack } from "@mantine/core";
import { AiAssistantsBlock } from "../cards/AiAssistantsBlock";
import { ApiKeysBlock } from "../cards/ApiKeysBlock";
import { SyncedDevicesBlock } from "../cards/SyncedDevicesBlock";

/** Apps and tools that read and change Bondery data. */
export function ConnectionsSection({ apiBaseUrl }: { apiBaseUrl: string }) {
  return (
    <Stack gap="xl">
      <AiAssistantsBlock apiBaseUrl={apiBaseUrl} />
      <SyncedDevicesBlock />
      <ApiKeysBlock apiBaseUrl={apiBaseUrl} />
    </Stack>
  );
}
