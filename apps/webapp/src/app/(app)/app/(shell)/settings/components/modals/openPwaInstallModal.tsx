"use client";

import { modals } from "@mantine/modals";
import { createModalId } from "@/lib/modals";
import { PwaInstallModal } from "./PwaInstallModal";
import { PwaInstallModalTitle } from "./PwaInstallModalTitle";

export function openPwaInstallModal() {
  const modalId = createModalId("pwa-install");

  modals.open({
    children: <PwaInstallModal modalId={modalId} />,
    modalId,
    size: "md",
    title: <PwaInstallModalTitle />,
  });
}
