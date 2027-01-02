/** Every screen of the board, rendered with our real components at the real screen size. */
import "@mantine/core/styles.css";
import "@mantine/notifications/styles.css";
import "@bondery/mantine-next/styles";
import "./scenes.css";
import { ModalFooter } from "@bondery/mantine-next/Modal/ModalFooter";
import { ModalTitle } from "@bondery/mantine-next/Modal/ModalTitle";
import { PersonChip } from "@bondery/mantine-next/PersonChip";
import { bonderyTheme } from "@bondery/mantine-next/theme";
import {
  ActionIcon,
  Autocomplete,
  Box,
  Group,
  MantineProvider,
  Modal,
  Stack,
  Text,
  TextInput,
  ThemeIcon,
  Title,
  v8CssVariablesResolver,
} from "@mantine/core";
import type { NotificationData } from "@mantine/notifications";
import {
  IconAddressBook,
  IconArrowMerge,
  IconCircleCheck,
  IconCompass,
  IconHome,
  IconMapPin,
  IconMenu2,
  IconSearch,
  IconUsers,
} from "@tabler/icons-react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { PersonFactsSection } from "@/app/(app)/app/(shell)/person/[personId]/components/info/PersonFactsSection";
import { DuplicateCard, FixToolbar, LinkedinCard, MapCard, MissCards } from "./cards";
import { ALL_FOUND, Corner, LINKEDIN, SOME_MISSING, WAITING, WORKING } from "./corner";

const PHONE = { height: 844, width: 390 };
const STATE = { height: 150, width: 390 };
const MAP_CARD = { missing: 190, working: 130 };
const noop = () => undefined;

const PEOPLE = [
  ["Ada", "Lovelace", "London"],
  ["Charles", "Babbage", "London"],
  ["Mary", "Somerville", "Burntisland"],
  ["George", "Boole", "Cork"],
  ["Michael", "Faraday", "London"],
];

function PhonePage({ children, title }: { children: ReactNode; title: string }) {
  return (
    <>
      <header className="phoneHeader">
        <Text fw={600} fz={20} truncate>
          {title}
        </Text>
        <ActionIcon aria-label="Menu" ml="auto" size={44} variant="default">
          <IconMenu2 size={22} />
        </ActionIcon>
      </header>
      <Stack gap="md" p="md">
        {children}
      </Stack>
    </>
  );
}

function DesktopPage({
  children,
  controls,
  icon,
  title,
}: {
  children: ReactNode;
  controls?: ReactNode;
  icon: ReactNode;
  title: string;
}) {
  return (
    <Box p="xl">
      <Group justify="space-between" mb="xl">
        <Group gap="sm">
          {icon}
          <Title order={1}>{title}</Title>
        </Group>
        {controls}
      </Group>
      {children}
    </Box>
  );
}

const people = (
  <Stack gap="md">
    <TextInput leftSection={<IconSearch size={16} />} placeholder="Search people" />
    {PEOPLE.map(([firstName, lastName, city]) => (
      <Group justify="space-between" key={lastName}>
        <PersonChip firstName={firstName} lastName={lastName} />
        <Text c="dimmed" size="sm">
          {city}
        </Text>
      </Group>
    ))}
  </Stack>
);

/** The markup of `ImportFinishedStep`. */
function Imported({ description }: { description?: string }) {
  return (
    <>
      <PhonePage title="Settings">{null}</PhonePage>
      <Modal
        onClose={noop}
        opened
        title={<ModalTitle icon={<IconAddressBook size={24} />} text="Import contacts" />}
      >
        <Stack gap="md">
          <Stack gap="sm">
            <Stack align="center" gap="sm" pt="sm">
              <ThemeIcon color="green" radius="xl" size={64} variant="light">
                <IconCircleCheck size={36} stroke={1.5} />
              </ThemeIcon>
              <Title order={4} ta="center">
                412 contacts imported
              </Title>
            </Stack>
            {description ? (
              <Text c="dimmed" size="sm" ta="center">
                {description}
              </Text>
            ) : null}
          </Stack>
          <ModalFooter
            actionLabel="View contacts"
            actionLeftSection={<IconUsers size={16} />}
            cancelLabel="Close"
            onAction={noop}
            onCancel={noop}
          />
        </Stack>
      </Modal>
    </>
  );
}

/** The field of `LocationLookupInput`, with its suggestions open. */
function FindAddress() {
  return (
    <Modal
      onClose={noop}
      opened
      title={<ModalTitle icon={<IconMapPin size={24} />} text="Find on map" />}
    >
      <Stack gap="md">
        <Group gap="xs">
          <PersonChip firstName="Mary" lastName="Somerville" />
          <Text size="sm">The cottage by the mill</Text>
        </Group>
        <Autocomplete
          comboboxProps={{ withinPortal: false }}
          data={["Burntisland, Fife, GB", "Burntisland Road, Kinghorn, GB"]}
          data-autofocus
          dropdownOpened
          label="Address"
          leftSection={<IconCompass size={16} />}
          mb={88}
          value="Burntisland"
        />
        <ModalFooter actionLabel="Add pin" cancelLabel="Cancel" onAction={noop} onCancel={noop} />
      </Stack>
    </Modal>
  );
}

const fixPhone = (children: ReactNode) => (
  <PhonePage title="Fix & merge">
    <FixToolbar />
    {children}
  </PhonePage>
);

interface Scene {
  height: number;
  node: ReactNode;
  theme?: "dark" | "light";
  width: number;
}

const state = (...cards: NotificationData[]) => ({ ...STATE, node: <Corner cards={cards} /> });
const mapCard = (isWorking: boolean, height: number) => ({
  height,
  node: (
    <Box p="md">
      <MapCard isWorking={isWorking} />
    </Box>
  ),
  width: 390,
});

const SCENES: Record<string, Scene> = {
  "all-found": { ...state(ALL_FOUND), height: 170 },
  "both-jobs": { ...state(LINKEDIN, WORKING), height: 250 },
  "desk-fix": {
    height: 720,
    node: (
      <DesktopPage
        controls={<FixToolbar />}
        icon={<IconArrowMerge size={28} stroke={1.5} />}
        title="Fix & merge"
      >
        <Stack gap="xl">
          <LinkedinCard />
          <Stack gap="sm">
            <DuplicateCard />
            <MissCards />
          </Stack>
        </Stack>
      </DesktopPage>
    ),
    width: 1000,
  },
  "desk-working": {
    height: 560,
    node: (
      <>
        <DesktopPage icon={<IconUsers size={28} stroke={1.5} />} title="People">
          {people}
        </DesktopPage>
        <Corner cards={[WORKING]} />
      </>
    ),
    width: 1000,
  },
  find: {
    ...PHONE,
    node: (
      <>
        {fixPhone(<MissCards />)}
        <FindAddress />
      </>
    ),
  },
  "fix-dark": { ...PHONE, node: fixPhone(<MissCards />), theme: "dark" },
  "fix-narrow": { height: 620, node: fixPhone(<MissCards />), width: 320 },
  "fix-phone": {
    ...PHONE,
    node: fixPhone(
      <>
        <DuplicateCard />
        <MissCards />
      </>,
    ),
  },
  imported: {
    ...PHONE,
    node: (
      <Imported description="In the background, we are adding map pins to your contacts' addresses." />
    ),
  },
  "imported-no-map": { ...PHONE, node: <Imported /> },
  "map-missing": mapCard(false, MAP_CARD.missing),
  "map-working": mapCard(true, MAP_CARD.working),
  person: {
    height: 170,
    node: (
      <Box p="md">
        <PersonFactsSection addLabel="Add address" emptyText="" onAdd={noop} title="Addresses">
          <Group gap="sm">
            <IconHome size={20} />
            <Text size="sm">The cottage by the mill</Text>
          </Group>
        </PersonFactsSection>
      </Box>
    ),
    width: 390,
  },
  "some-missing": { ...state(SOME_MISSING), height: 200 },
  waiting: state(WAITING),
  working: state(WORKING),
  "working-dark": { ...state(WORKING), theme: "dark" },
  "working-phone": {
    ...PHONE,
    node: (
      <>
        <PhonePage title="People">{people}</PhonePage>
        <Corner cards={[WORKING]} />
      </>
    ),
  },
};

declare global {
  interface Window {
    scenes: Record<string, { height: number; width: number }>;
    showScene: (name: string) => void;
  }
}

window.scenes = Object.fromEntries(
  Object.entries(SCENES).map(([name, { height, width }]) => [name, { height, width }]),
);
window.showScene = (name) => {
  const { node, theme = "light" } = SCENES[name];
  createRoot(document.querySelector("#root") as HTMLElement).render(
    <MantineProvider
      cssVariablesResolver={v8CssVariablesResolver}
      forceColorScheme={theme}
      theme={bonderyTheme}
    >
      {node}
    </MantineProvider>,
  );
};
