import {
  type Icon,
  IconAdjustmentsAlt,
  IconAdjustmentsHorizontal,
  IconArrowsLeftRight,
  IconCreditCard,
  IconDatabaseExport,
  IconDatabaseImport,
  IconTag,
  IconUserCircle,
} from "@tabler/icons-react";
import type { SettingsSectionId } from "@/lib/navigation/settingsSections";

export const settingsSectionIcons: Record<SettingsSectionId, Icon> = {
  advanced: IconAdjustmentsAlt,
  connections: IconArrowsLeftRight,
  destinations: IconDatabaseExport,
  preferences: IconAdjustmentsHorizontal,
  profile: IconUserCircle,
  sources: IconDatabaseImport,
  subscription: IconCreditCard,
  tags: IconTag,
};
