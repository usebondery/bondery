"use client";

import { modals } from "@mantine/modals";
import type { AssistantId } from "@/lib/mcp/assistants";
import { createModalId } from "@/lib/modals";
import { McpModal } from "./McpModal";
import { McpModalTitle } from "./McpModalTitle";

interface OpenMcpModalOptions {
  apiBaseUrl: string;
  initialAssistant?: AssistantId | null;
}

export function openMcpModal({ apiBaseUrl, initialAssistant = null }: OpenMcpModalOptions) {
  const modalId = createModalId("mcp");

  modals.open({
    children: (
      <McpModal apiBaseUrl={apiBaseUrl} initialAssistant={initialAssistant} modalId={modalId} />
    ),
    modalId,
    size: "xl",
    title: <McpModalTitle />,
  });
}
