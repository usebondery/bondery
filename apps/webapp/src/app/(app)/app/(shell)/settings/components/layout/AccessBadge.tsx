"use client";

import { Badge } from "@mantine/core";
import { IconEye, IconShieldCheck } from "@tabler/icons-react";

interface AccessBadgeProps {
  access: "full" | "read";
  label: string;
}

/** What an API key or an assistant may do. */
export function AccessBadge({ access, label }: AccessBadgeProps) {
  const isFull = access === "full";
  const AccessIcon = isFull ? IconShieldCheck : IconEye;

  return (
    <Badge
      color={isFull ? undefined : "gray"}
      fw={500}
      leftSection={<AccessIcon aria-hidden size={12} />}
      tt="none"
      variant="light"
    >
      {label}
    </Badge>
  );
}
