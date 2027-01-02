/** The green map cards. `RecommendationCard` has blue and yellow, so this uses its layout and look. */
import { PersonChip } from "@bondery/mantine-next/PersonChip";
import { Button, Group, Paper, SegmentedControl, Stack, Text } from "@mantine/core";
import {
  IconBrandLinkedin,
  IconCheck,
  IconEye,
  IconEyeOff,
  IconMapPin,
  IconMapPinQuestion,
  IconRefresh,
  IconUsers,
  IconX,
} from "@tabler/icons-react";
import type { ReactNode } from "react";
import { cardStyles } from "@/components/contacts/recommendationCardLayout";

/** Green 8, because white text on green 6 is hard to read. */
const GEO_BUTTON = "green.8";

interface Person {
  firstName: string;
  lastName: string;
}

const MISSES: { address: string; person: Person }[] = [
  {
    address: "The cottage by the mill",
    person: { firstName: "Mary", lastName: "Somerville" },
  },
  { address: "Flat 4, old school house", person: { firstName: "George", lastName: "Boole" } },
  { address: "c/o Royal Institution", person: { firstName: "Michael", lastName: "Faraday" } },
];

function AccentCard({
  actions,
  badge,
  children,
  color,
  icon,
}: {
  actions?: ReactNode;
  badge: string;
  children: ReactNode;
  color: "blue" | "green" | "yellow";
  icon: ReactNode;
}) {
  return (
    <Paper
      p="md"
      radius="md"
      style={{ borderLeft: `2px solid var(--mantine-color-${color}-6)` }}
      withBorder
    >
      <div className={cardStyles.layout}>
        <div className={cardStyles.content}>
          <Group c={`${color}.6`} gap={4}>
            {icon}
            <Text fw={600} size="sm">
              {badge}
            </Text>
          </Group>
          {children}
        </div>
        {actions ? <div className={cardStyles.actions}>{actions}</div> : null}
      </div>
    </Paper>
  );
}

function LinkedinCard() {
  return (
    <AccentCard
      actions={
        <Button color="blue" leftSection={<IconBrandLinkedin size={16} />}>
          Enrich all
        </Button>
      }
      badge="LinkedIn"
      color="blue"
      icon={<IconBrandLinkedin size={14} />}
    >
      <Text fw={500} size="sm">
        32 contacts can be enriched
      </Text>
    </AccentCard>
  );
}

function DuplicateCard() {
  return (
    <AccentCard
      actions={
        <>
          <Button leftSection={<IconX size={16} />} variant="default">
            Decline
          </Button>
          <Button leftSection={<IconCheck size={16} />}>Merge</Button>
        </>
      }
      badge="Duplicate"
      color="yellow"
      icon={<IconUsers size={14} />}
    >
      <div className={cardStyles.people}>
        <PersonChip firstName="Ada" lastName="Lovelace" />
        <Text c="dimmed" fw={500} size="sm">
          merge with
        </Text>
        <PersonChip firstName="Ada" lastName="King" />
      </div>
    </AccentCard>
  );
}

function MissCard({ address, person }: { address: string; person: Person }) {
  return (
    <AccentCard
      actions={
        <>
          <Button leftSection={<IconX size={16} />} variant="default">
            Keep as is
          </Button>
          <Button color={GEO_BUTTON} leftSection={<IconMapPin size={16} />}>
            Find it
          </Button>
        </>
      }
      badge="Not on the map"
      color="green"
      icon={<IconMapPinQuestion size={14} />}
    >
      <div className={cardStyles.people}>
        <PersonChip {...person} />
        <Text size="sm">{address}</Text>
      </div>
    </AccentCard>
  );
}

/** The first three, so that many misses do not make the page endless. */
function MissCards() {
  return (
    <Stack gap="sm">
      {MISSES.map((miss) => (
        <MissCard key={miss.address} {...miss} />
      ))}
      <Button color="gray" variant="subtle">
        Show 11 more
      </Button>
    </Stack>
  );
}

/** On the map page, above the map. */
function MapCard({ isWorking }: { isWorking: boolean }) {
  return (
    <AccentCard
      actions={
        isWorking ? undefined : (
          <Button color={GEO_BUTTON} leftSection={<IconMapPinQuestion size={16} />}>
            Review
          </Button>
        )
      }
      badge={isWorking ? "Adding map pins" : "Not on the map"}
      color="green"
      icon={isWorking ? <IconMapPin size={14} /> : <IconMapPinQuestion size={14} />}
    >
      <Text fw={500} size="sm">
        {isWorking ? "302 addresses are still waiting for a pin" : "We couldn't find 14 addresses"}
      </Text>
    </AccentCard>
  );
}

const view = (icon: ReactNode, label: string) => (
  <Group gap={6} justify="center" wrap="nowrap">
    {icon}
    <span>{label}</span>
  </Group>
);

function FixToolbar() {
  return (
    <Group gap="sm" wrap="nowrap">
      <SegmentedControl
        data={[
          { label: view(<IconEye size={14} />, "Active"), value: "active" },
          { label: view(<IconEyeOff size={14} />, "Hidden"), value: "hidden" },
        ]}
        flex={{ base: 1, sm: "none" }}
      />
      <Button leftSection={<IconRefresh size={16} />} variant="default" visibleFrom="sm">
        Refresh suggestions
      </Button>
      <Button aria-label="Refresh suggestions" hiddenFrom="sm" px="sm" variant="default">
        <IconRefresh size={16} />
      </Button>
    </Group>
  );
}

export { DuplicateCard, FixToolbar, LinkedinCard, MapCard, MissCards };
