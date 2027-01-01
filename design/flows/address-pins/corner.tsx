/** The cards in the corner: our notification templates in the host that LinkedIn enrichment uses. */

import {
  ACTION_NOTIFICATION_AUTO_CLOSE_MS,
  statusNotificationTemplate,
  successNotificationTemplate,
} from "@bondery/mantine-next/Notifications";
import { PersonChip } from "@bondery/mantine-next/PersonChip";
import { Group, Progress, Stack, Text } from "@mantine/core";
import {
  createNotificationsStore,
  type NotificationData,
  Notifications,
  notifications,
} from "@mantine/notifications";
import { type ReactNode, useEffect, useState } from "react";

const TOTAL = 430;
const DONE = 128;
const noop = () => undefined;

/** The body of `EnrichStatusNotificationContent`, with the text and the color of this job. */
function StatusBody({
  color,
  count,
  done,
  text,
  total,
}: {
  color: "blue" | "gray" | "green";
  count: string;
  done: number;
  text: ReactNode;
  total: number;
}) {
  return (
    <Stack gap="xs" mt={4}>
      <Group align="center" justify="space-between" wrap="nowrap">
        {text}
        <Text c="dimmed" size="xs" style={{ whiteSpace: "nowrap" }}>
          {count}
        </Text>
      </Group>
      <Progress color={color} size="md" value={(done / total) * 100} />
    </Stack>
  );
}

const small = (text: string) => (
  <Text c="dimmed" size="xs">
    {text}
  </Text>
);

/** No close button: `statusNotificationTemplate` hides it. */
const WORKING: NotificationData = {
  ...statusNotificationTemplate({
    id: "pins",
    message: (
      <StatusBody
        color="green"
        count={`${DONE} / ${TOTAL}`}
        done={DONE}
        text={small("You can keep working or close Bondery.")}
        total={TOTAL}
      />
    ),
    title: "Adding map pins to addresses",
  }),
  color: "green",
};

/** Nothing runs now, so the person can close it. */
const WAITING: NotificationData = {
  ...statusNotificationTemplate({
    id: "pins",
    message: (
      <StatusBody
        color="gray"
        count={`${DONE} / ${TOTAL}`}
        done={DONE}
        text={small("The map service doesn't answer. We'll try again later.")}
        total={TOTAL}
      />
    ),
    title: "The other map pins will come later",
  }),
  color: "gray",
  withCloseButton: true,
};

const LINKEDIN: NotificationData = statusNotificationTemplate({
  id: "linkedin",
  message: (
    <StatusBody
      color="blue"
      count="7 / 32"
      done={7}
      text={
        <Group gap="xs" wrap="nowrap">
          {small("Currently enriching:")}
          <PersonChip firstName="Charles" lastName="Babbage" size="sm" />
        </Group>
      }
      total={32}
    />
  ),
  title: "Enriching from LinkedIn",
});

const ALL_FOUND: NotificationData = successNotificationTemplate({
  action: { label: "Open map", onClick: noop },
  id: "pins",
  reason: "long-running",
  title: `Added ${TOTAL} map pins`,
});

const SOME_MISSING: NotificationData = successNotificationTemplate({
  action: { label: "Review addresses", onClick: noop },
  description: "We couldn't find 14 addresses. They are saved as you wrote them.",
  id: "pins",
  reason: "long-running",
  title: "Added 416 map pins",
});

function Corner({ cards }: { cards: NotificationData[] }) {
  const [store] = useState(createNotificationsStore);
  useEffect(() => {
    for (const card of cards) {
      // The line that runs out never stands still, so an image cannot wait for it.
      const isClosing = card.autoClose === ACTION_NOTIFICATION_AUTO_CLOSE_MS;
      notifications.show(isClosing ? { ...card, autoClose: false } : card, store);
    }
  }, [cards, store]);
  return <Notifications autoClose={false} limit={2} position="bottom-right" store={store} />;
}

export { ALL_FOUND, Corner, LINKEDIN, SOME_MISSING, WAITING, WORKING };
