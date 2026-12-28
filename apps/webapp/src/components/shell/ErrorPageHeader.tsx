"use client";

import type { AppHref } from "@bondery/mantine-next";
import { IconMessageCircle, IconSettings, IconUser } from "@tabler/icons-react";
import { PageHeader } from "./PageHeader";

interface ErrorPageHeaderProps {
  backHref?: AppHref;
  iconType: "user" | "message-circle" | "settings";
  title: string;
}

const iconMap = {
  "message-circle": IconMessageCircle,
  settings: IconSettings,
  user: IconUser,
} as const;

export function ErrorPageHeader({ iconType, title, backHref }: ErrorPageHeaderProps) {
  const Icon = iconMap[iconType];
  return <PageHeader backHref={backHref} icon={Icon} title={title} />;
}
