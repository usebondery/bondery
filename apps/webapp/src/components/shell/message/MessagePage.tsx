import { type AppHref, ButtonLink } from "@bondery/mantine-next";
import { Button, Stack, Text, Title } from "@mantine/core";
import type { Icon } from "@tabler/icons-react";
import { MessageArt, type MessageArtName } from "./MessageArt";
import classes from "./MessagePage.module.css";

const BUTTON_ICON_SIZE = 20;

/** The one button that leads on. */
type MessageAction = { icon: Icon; label: string } & (
  | { href: AppHref; isLoading?: never; onClick?: never }
  | { href?: never; isLoading?: boolean; onClick: () => void }
);

interface MessagePageProps {
  action: MessageAction;
  art: MessageArtName;
  /** Change it to play the motion again. */
  artKey?: number;
  /** Level 1 for a page of its own, level 2 below a page header. */
  headingOrder: 1 | 2;
  /** The page has no shell around it, so it fills the window. */
  isStandalone?: boolean;
  text: string;
  title: string;
}

function MessageButton({ href, icon: ActionIcon, isLoading, label, onClick }: MessageAction) {
  const look = {
    leftSection: <ActionIcon size={BUTTON_ICON_SIZE} />,
    radius: "xl",
    size: "md",
  } as const;

  return href ? (
    <ButtonLink href={href} {...look}>
      {label}
    </ButtonLink>
  ) : (
    <Button loading={isLoading ?? false} onClick={onClick} {...look}>
      {label}
    </Button>
  );
}

/** A page that has nothing to show: a drawing, what happened, and one button. */
function MessagePage({
  action,
  art,
  artKey,
  headingOrder,
  isStandalone = false,
  text,
  title,
}: MessagePageProps) {
  return (
    <Stack
      align="center"
      className={classes["page"] ?? ""}
      data-message-page
      data-standalone={isStandalone || undefined}
      gap="xl"
      justify="center"
      p="lg"
    >
      <MessageArt key={artKey} name={art} />
      <Stack align="center" className={classes["words"] ?? ""} gap="xs" maw="24rem">
        <Title order={headingOrder} size="h2" ta="center" textWrap="balance">
          {title}
        </Title>
        <Text c="dimmed" ta="center">
          {text}
        </Text>
      </Stack>
      <MessageButton {...action} />
    </Stack>
  );
}

export { type MessageAction, MessagePage };
