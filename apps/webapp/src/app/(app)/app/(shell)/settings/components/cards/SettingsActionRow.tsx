import { Box, Flex } from "@mantine/core";
import type { ReactNode } from "react";
import classes from "./SettingsActionRow.module.css";

const styles = {
  action: classes["action"] ?? "",
};

interface SettingsActionRowProps {
  /** One button. */
  action: ReactNode;
  /** Title and description. */
  children: ReactNode;
}

/** Button of a card header, which a phone shows at full width below the card description. */
export function SettingsPhoneAction({ children }: { children: ReactNode }) {
  return (
    <Box className={styles.action} hiddenFrom="sm">
      {children}
    </Box>
  );
}

/**
 * Settings row with a button. Desktop: text, then the button at the end of the row.
 * Phone: title, description, then the button at full width.
 */
export function SettingsActionRow({ action, children }: SettingsActionRowProps) {
  return (
    <Flex
      align={{ base: "stretch", sm: "flex-start" }}
      direction={{ base: "column", sm: "row" }}
      gap="md"
      justify="space-between"
    >
      <Box flex={{ sm: 1 }} miw={0}>
        {children}
      </Box>
      <Box className={styles.action} style={{ flexShrink: 0 }}>
        {action}
      </Box>
    </Flex>
  );
}
