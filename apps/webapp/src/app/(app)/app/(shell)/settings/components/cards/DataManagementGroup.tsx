import { Box, Group, Stack, Text } from "@mantine/core";
import type { Icon } from "@tabler/icons-react";
import type { ReactNode } from "react";

/** Keeps a hash link clear of the top edge of the page. */
const SCROLL_MARGIN = { scrollMarginTop: "var(--mantine-spacing-md)" };

interface DataManagementGroupProps {
  children: ReactNode;
  description: string;
  icon: Icon;
  title: string;
}

interface DataManagementBlockProps {
  children: ReactNode;
  description: string;
  id?: string;
  title: string;
}

/**
 * One direction in which data moves: into Bondery, out of Bondery, or both.
 * Render it inside a `CardSection`: `Card` pads only the sections that are its direct children.
 */
export function DataManagementGroup({
  children,
  description,
  icon: GroupIcon,
  title,
}: DataManagementGroupProps) {
  return (
    <Stack gap="lg">
      <Group align="flex-start" gap="xs" wrap="nowrap">
        <Box component="span" display="inline-flex" pt={2} style={{ flexShrink: 0 }}>
          <GroupIcon size={18} stroke={1.5} />
        </Box>
        <div>
          <Text fw={600} size="md">
            {title}
          </Text>
          <Text c="dimmed" size="xs">
            {description}
          </Text>
        </div>
      </Group>
      {children}
    </Stack>
  );
}

/** One way to move the data inside a `DataManagementGroup`, such as one-time imports. */
export function DataManagementBlock({
  children,
  description,
  id,
  title,
}: DataManagementBlockProps) {
  return (
    <Stack gap="sm" id={id} style={SCROLL_MARGIN}>
      <div>
        <Text fw={500} size="sm">
          {title}
        </Text>
        <Text c="dimmed" size="xs">
          {description}
        </Text>
      </div>
      {children}
    </Stack>
  );
}
