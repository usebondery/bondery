/** The cards in the corner: our notification templates in the host that LinkedIn enrichment uses. */

import {
  ACTION_NOTIFICATION_AUTO_CLOSE_MS,
  StatusNotificationContent,
  statusNotificationTemplate,
} from "@bondery/mantine-next/Notifications";
import { PersonChip } from "@bondery/mantine-next/PersonChip";
import { Button, Group } from "@mantine/core";
import {
  createNotificationsStore,
  type NotificationData,
  Notifications,
  notifications,
} from "@mantine/notifications";
import { IconMap2, IconMapPinQuestion } from "@tabler/icons-react";
import { type ReactNode, useEffect, useState } from "react";

const TOTAL = 430;
const DONE = 128;

function Work({
  color,
  done,
  text,
  total,
}: {
  color: "blue" | "gray" | "green";
  done: number;
  text: ReactNode;
  total: number;
}) {
  return (
    <StatusNotificationContent
      count={`${done} / ${total}`}
      isWorking={color !== "gray"}
      progress={{ color, percent: (done / total) * 100 }}
    >
      {text}
    </StatusNotificationContent>
  );
}

/** No close button: `statusNotificationTemplate` hides it. */
const WORKING: NotificationData = statusNotificationTemplate({
  color: "green",
  id: "pins",
  message: (
    <Work color="green" done={DONE} text="You can keep working or close Bondery." total={TOTAL} />
  ),
  title: "Adding map pins to addresses",
});

/** Nothing runs now, so the person can close it. */
const WAITING: NotificationData = statusNotificationTemplate({
  color: "gray",
  id: "pins",
  isClosable: true,
  message: (
    <Work
      color="gray"
      done={DONE}
      text="The map service doesn't answer. We'll try again later."
      total={TOTAL}
    />
  ),
  title: "The other map pins will come later",
});

const LINKEDIN: NotificationData = statusNotificationTemplate({
  id: "linkedin",
  message: (
    <Work
      color="blue"
      done={7}
      text={
        <Group gap="xs" wrap="nowrap">
          <span>Currently enriching:</span>
          <PersonChip firstName="Charles" lastName="Babbage" size="sm" />
        </Group>
      }
      total={32}
    />
  ),
  title: "Enriching from LinkedIn",
});

const ALL_FOUND: NotificationData = statusNotificationTemplate({
  color: "green",
  id: "pins",
  isResult: true,
  message: (
    <StatusNotificationContent
      actions={
        <Button color="green.8" leftSection={<IconMap2 size={12} />} size="xs">
          Open map
        </Button>
      }
    >
      Your contacts' addresses are on the map now.
    </StatusNotificationContent>
  ),
  title: `Added ${TOTAL} map pins`,
});

const SOME_MISSING: NotificationData = statusNotificationTemplate({
  color: "green",
  id: "pins",
  isResult: true,
  message: (
    <StatusNotificationContent
      actions={
        <Button color="green.8" leftSection={<IconMapPinQuestion size={12} />} size="xs">
          Review addresses
        </Button>
      }
    >
      We couldn't find 14 addresses. They are saved as you wrote them.
    </StatusNotificationContent>
  ),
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
