"use client";

import { modals } from "@mantine/modals";
import { createModalId } from "@/lib/modals";
import { ThunderbirdImportModal } from "./ThunderbirdImportModal";
import { ThunderbirdImportModalTitle } from "./ThunderbirdImportModalTitle";

interface OpenThunderbirdImportModalOptions {
  showNavigationProgress?: boolean;
}

export function openThunderbirdImportModal({
  showNavigationProgress = true,
}: OpenThunderbirdImportModalOptions = {}) {
  const modalId = createModalId("thunderbird-import");

  modals.open({
    children: (
      <ThunderbirdImportModal modalId={modalId} showNavigationProgress={showNavigationProgress} />
    ),
    modalId,
    size: "lg",
    title: <ThunderbirdImportModalTitle />,
  });
}
