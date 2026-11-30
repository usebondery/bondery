"use client";

import type { VCardSourceId } from "@bondery/schemas";
import { modals } from "@mantine/modals";
import { createModalId } from "@/lib/modals";
import { VCardImportModal } from "./VCardImportModal";
import { VCardImportModalTitle } from "./VCardImportModalTitle";

interface OpenVCardImportModalOptions {
  showNavigationProgress?: boolean;
  source?: VCardSourceId;
}

export function openVCardImportModal({
  showNavigationProgress = true,
  source = "other",
}: OpenVCardImportModalOptions = {}) {
  const modalId = createModalId("vcard-import");

  modals.open({
    children: (
      <VCardImportModal
        modalId={modalId}
        showNavigationProgress={showNavigationProgress}
        source={source}
      />
    ),
    modalId,
    size: "lg",
    title: <VCardImportModalTitle source={source} />,
  });
}
