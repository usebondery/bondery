"use client";

import { modals } from "@mantine/modals";
import { createModalId } from "@/lib/modals";
import { CardDavModal } from "./CardDavModal";
import { CardDavModalTitle } from "./CardDavModalTitle";

interface OpenCardDavModalOptions {
  /** `name` skips the about step. Used when a step-up redirect returns to "Add device". */
  initialStep?: "about" | "name";
  /** Opens at the rotate confirm for this device, then shows the new password once. */
  rotateDevice?: { id: string; name: string };
}

export function openCardDavModal({
  initialStep = "about",
  rotateDevice,
}: OpenCardDavModalOptions = {}) {
  const modalId = createModalId("carddav");

  modals.open({
    centered: true,
    children: (
      <CardDavModal initialStep={initialStep} modalId={modalId} rotateDevice={rotateDevice} />
    ),
    modalId,
    size: "md",
    title: <CardDavModalTitle isRotate={rotateDevice !== undefined} />,
  });
}
