import { Stack, Text, Title } from "@mantine/core";
import type { ReactNode } from "react";
import { MissingArt, type MissingArtName } from "./MissingArt";

interface MessagePageProps {
  /** The one button that leads on. */
  action: ReactNode;
  art: MissingArtName;
  /** Change it to play the motion again. */
  artKey?: number;
  /** The page has no shell around it, so it fills the window. */
  isStandalone?: boolean;
  text: string;
  title: string;
}

/** A page that has nothing to show: a drawing, what happened, and one button. */
export function MessagePage({
  action,
  art,
  artKey,
  isStandalone = false,
  text,
  title,
}: MessagePageProps) {
  return (
    <Stack align="center" gap="xl" justify="center" mih={isStandalone ? "100dvh" : "70dvh"} p="lg">
      <MissingArt key={artKey} name={art} />
      <Stack align="center" gap="xs" maw="24rem">
        <Title order={1} size="h2" ta="center">
          {title}
        </Title>
        <Text c="dimmed" ta="center">
          {text}
        </Text>
      </Stack>
      {action}
    </Stack>
  );
}
