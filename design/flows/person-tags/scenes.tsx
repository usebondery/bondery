/** Every screen of the board, rendered with our real components at the real screen size. */
import "@mantine/core/styles.css";
import "@mantine/notifications/styles.css";
import "@bondery/mantine-next/styles";
import "./scenes.css";
import {
  BONDERY_NOTIFICATIONS_PROPS,
  errorNotificationTemplate,
} from "@bondery/mantine-next/Notifications";
import { PhoneActionBar } from "@bondery/mantine-next/PhoneActionBar";
import { Tabs } from "@bondery/mantine-next/Tabs";
import { bonderyTheme } from "@bondery/mantine-next/theme";
import {
  ActionIcon,
  Box,
  Button,
  Group,
  MantineProvider,
  Paper,
  Popover,
  Stack,
  Text,
  Title,
  v8CssVariablesResolver,
} from "@mantine/core";
import { Notifications, notifications } from "@mantine/notifications";
import {
  IconArrowLeft,
  IconBrandLinkedin,
  IconCalendarEvent,
  IconCalendarPlus,
  IconMenu2,
  IconPencil,
  IconPlus,
  IconSearch,
  IconShare,
  IconTags,
  IconUser,
  IconUserCircle,
  IconUsersPlus,
} from "@tabler/icons-react";
import { type ReactNode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  ADA_TAGS,
  ALUMNI,
  CLIMBING,
  CreateRow,
  CUSTOM,
  CustomColor,
  CustomColorSheet,
  EditorSheet,
  ListSheet,
  MANY,
  MATHEMATICS,
  Pills,
  TAGS,
  type Tag,
  TagRow,
  TagRows,
  TagSearch,
  WOODWORKING,
} from "./parts";

const PHONE = { height: 844, width: 390 };
/** The page below the tags is empty here, so a shorter screen shows enough. */
const PAGE = { height: 460, width: 390 };
/** The keyboard takes 290px. The app shrinks with it, so the sheet stays above it. */
const PHONE_KEYBOARD = { height: 554, width: 390 };
const NARROW = { height: 620, width: 320 };
const DESKTOP = { height: 620, width: 1000 };
const DIALOG = { height: 760, width: 1000 };
const noop = () => undefined;

const BAR_ACTIONS = [
  { icon: <IconCalendarPlus size={22} />, key: "log", label: "Log interaction" },
  { icon: <IconUsersPlus size={22} />, key: "groups", label: "Edit groups" },
  { icon: <IconShare size={22} />, key: "share", label: "Share" },
  { icon: <IconPencil size={22} />, key: "more", label: "More", phonePlacement: "menu" as const },
];

function PersonTabs({ children }: { children: ReactNode }) {
  const tab = (value: string, label: string, icon: ReactNode) => ({
    content: children,
    icon,
    label,
    value,
  });
  return (
    <Tabs
      items={[
        tab("interactions", "Interactions", <IconCalendarEvent key="i" size={16} />),
        tab("about", "About", <IconUserCircle key="a" size={16} />),
        tab("organize", "Organize", <IconTags key="o" size={16} />),
        tab("linkedin", "LinkedIn", <IconBrandLinkedin key="l" size={16} />),
      ]}
      value="organize"
    />
  );
}

/** One button for both states: Add tags while there are none, then Edit tags. */
function TagsSection({
  action,
  size,
  tags,
}: {
  action?: ReactNode;
  size?: "sm" | "md";
  tags: Tag[];
}) {
  const hasTags = tags.length > 0;
  const button = (
    <Button
      leftSection={hasTags ? <IconPencil size={16} /> : <IconPlus size={16} />}
      mr={-18}
      size="sm"
      variant="subtle"
    >
      {hasTags ? "Edit tags" : "Add tags"}
    </Button>
  );
  return (
    <section>
      <Group justify="space-between" mb="xs">
        <Title fw={600} order={2} size="sm">
          Tags
        </Title>
        {action ?? button}
      </Group>
      {hasTags ? (
        <Pills size={size} tags={tags} />
      ) : (
        <Text c="dimmed" size="sm">
          No tags yet
        </Text>
      )}
    </section>
  );
}

function PhonePage({ tags = ADA_TAGS }: { tags?: Tag[] }) {
  return (
    <>
      <header className="phoneHeader">
        <ActionIcon aria-label="Back" size={TOUCH} variant="default">
          <IconArrowLeft size={22} />
        </ActionIcon>
        <Text fw={600} fz={20} truncate>
          Ada Lovelace
        </Text>
        <ActionIcon aria-label="Menu" ml="auto" size={TOUCH} variant="default">
          <IconMenu2 size={22} />
        </ActionIcon>
      </header>
      <Box p="md">
        <Paper p="md">
          <PersonTabs>
            <TagsSection tags={tags} />
          </PersonTabs>
        </Paper>
      </Box>
      <ActionIcon
        aria-label="Search"
        bottom={16}
        className="phoneSearch"
        left={16}
        pos="fixed"
        radius="xl"
        size={48}
        style={{ boxShadow: "var(--mantine-shadow-md)" }}
        variant="default"
      >
        <IconSearch size={22} />
      </ActionIcon>
      <PhoneActionBar
        actions={BAR_ACTIONS}
        label="Ada Lovelace"
        moreActionsLabel="More actions"
        onAction={noop}
        sheetIcon={<IconUser size={20} />}
      />
    </>
  );
}
const TOUCH = 44;

function DesktopPage({ isOpen, tags = ADA_TAGS }: { isOpen?: boolean; tags?: Tag[] }) {
  const button = (
    <Button leftSection={<IconPencil size={16} />} size="sm" variant="outline">
      Edit tags
    </Button>
  );
  const action = (
    <Popover opened={Boolean(isOpen)} position="bottom-end" shadow="md" width={400}>
      <Popover.Target>{button}</Popover.Target>
      <Popover.Dropdown p="xs">
        <Stack gap="xs">
          <TagSearch autoFocus />
          <TagRows active={2} />
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
  return (
    <Box p="xl">
      <Paper p="xl">
        <PersonTabs>
          <TagsSection action={action} size="sm" tags={tags} />
        </PersonTabs>
      </Paper>
    </Box>
  );
}

/** The color picker in a popover at the last swatch, which desktop has room for. */
function withPicker(swatch: ReactNode) {
  return (
    <Popover opened position="right-start" shadow="md" width={280}>
      <Popover.Target>{swatch}</Popover.Target>
      <Popover.Dropdown p="sm">
        <CustomColor color={CUSTOM} />
      </Popover.Dropdown>
    </Popover>
  );
}

function SaveFailed() {
  useEffect(() => {
    notifications.show({
      ...errorNotificationTemplate({
        description: "Check your connection and try again.",
        title: "Couldn't add Alumni",
      }),
      autoClose: false,
    });
  }, []);
  return (
    <ListSheet>
      <TagRows />
    </ListSheet>
  );
}

interface Scene {
  height: number;
  node: ReactNode;
  theme?: "dark" | "light";
  width: number;
}

const onPhone = (sheet?: ReactNode, tags?: Tag[]) => (
  <>
    <PhonePage tags={tags} />
    {sheet}
  </>
);
const list = (
  <ListSheet>
    <TagRows />
  </ListSheet>
);
const edit = <EditorSheet tag={MATHEMATICS} />;
const editCustom = <EditorSheet custom={CUSTOM} tag={WOODWORKING} />;
const picker = <CustomColorSheet tag={WOODWORKING} />;

const SCENES: Record<string, Scene> = {
  create: { ...PHONE, node: onPhone(<EditorSheet isNew tag={CLIMBING} />) },
  "desk-edit": {
    ...DIALOG,
    node: (
      <>
        <DesktopPage />
        <EditorSheet tag={MATHEMATICS} />
      </>
    ),
  },
  "desk-list": { ...DESKTOP, node: <DesktopPage isOpen /> },
  "desk-page": { ...DESKTOP, height: 300, node: <DesktopPage tags={TAGS} /> },
  "desk-picker": {
    ...DIALOG,
    node: (
      <>
        <DesktopPage />
        <EditorSheet custom={CUSTOM} tag={WOODWORKING} wrapCustom={withPicker} />
      </>
    ),
  },
  edit: { ...PHONE, node: onPhone(edit) },
  "edit-custom": { ...PHONE, node: onPhone(editCustom) },
  "edit-dark": { ...PHONE, node: onPhone(editCustom), theme: "dark" },
  "edit-exists": {
    ...PHONE,
    node: onPhone(
      <EditorSheet
        error="A tag with this name already exists."
        tag={{ ...MATHEMATICS, label: "Alumni" }}
      />,
    ),
  },
  "edit-kept": {
    ...PHONE,
    node: onPhone(
      <EditorSheet custom={CUSTOM} tag={{ ...WOODWORKING, color: MATHEMATICS.color }} />,
    ),
  },
  list: { ...PHONE, node: onPhone(list) },
  "list-create": {
    ...PHONE_KEYBOARD,
    node: onPhone(
      <ListSheet autoFocus value="Climbing">
        <CreateRow isActive label={CLIMBING.label} />
      </ListSheet>,
    ),
  },
  "list-created": {
    ...PHONE_KEYBOARD,
    node: onPhone(
      <ListSheet autoFocus>
        <TagRows on={3} tags={[CLIMBING, ...TAGS.slice(0, 2)]} />
      </ListSheet>,
      [...ADA_TAGS, CLIMBING],
    ),
  },
  "list-dark": { ...PHONE, node: onPhone(list), theme: "dark" },
  "list-failed": { ...PHONE, node: onPhone(<SaveFailed />) },
  "list-match": {
    ...PHONE_KEYBOARD,
    node: onPhone(
      <ListSheet autoFocus value="al">
        <div>
          <TagRow isActive tag={ALUMNI} />
          <CreateRow label="al" />
        </div>
      </ListSheet>,
    ),
  },
  page: { ...PAGE, node: onPhone() },
  "page-dark": { ...PAGE, node: onPhone(undefined, TAGS), theme: "dark" },
  "page-empty": { ...PAGE, node: onPhone(undefined, []) },
  "page-narrow": { ...NARROW, node: onPhone(undefined, MANY) },
  picker: { ...PHONE, node: onPhone(picker) },
  "picker-dark": { ...PHONE, node: onPhone(picker), theme: "dark" },
  "picker-rgb": {
    ...PHONE,
    node: onPhone(<CustomColorSheet code="rgb(138, 109, 59)" tag={WOODWORKING} />),
  },
  "picker-wrong": {
    ...PHONE,
    node: onPhone(
      <CustomColorSheet
        code="rgb(138, 109"
        error="Enter a full code, such as #8a6d3b or rgb(138, 109, 59)."
        tag={WOODWORKING}
      />,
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
      <Notifications {...BONDERY_NOTIFICATIONS_PROPS} />
      {node}
    </MantineProvider>,
  );
};
