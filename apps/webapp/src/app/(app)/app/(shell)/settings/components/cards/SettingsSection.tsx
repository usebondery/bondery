"use client";

import type { DocId } from "@bondery/helpers";
import { HelpButton } from "@bondery/mantine-next";
import {
  SettingsSection as SharedSettingsSection,
  type SettingsSectionProps as SharedSettingsSectionProps,
} from "@bondery/mantine-next/SettingsSection";

interface SettingsSectionProps extends Omit<SharedSettingsSectionProps, "help"> {
  helpDoc?: DocId;
  helpLabel?: string;
}

/** The shared settings card, with the documentation help button of the web app. */
export function SettingsSection({ helpDoc, helpLabel, ...props }: SettingsSectionProps) {
  return (
    <SharedSettingsSection
      {...props}
      help={helpLabel ? <HelpButton doc={helpDoc} label={helpLabel} /> : null}
    />
  );
}
