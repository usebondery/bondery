/** Sample data and the parts that the phone and the desktop share, built from our components. */
import { Checkbox } from "@bondery/mantine-next/Checkbox";
import { ModalFooter, ModalTitle } from "@bondery/mantine-next/Modal";
import {
  ActionIcon,
  Avatar,
  Center,
  ColorPicker,
  ColorSwatch,
  DEFAULT_THEME,
  Group,
  Input,
  InputBase,
  Modal,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import {
  IconArrowLeft,
  IconCheck,
  IconChevronRight,
  IconColorPicker,
  IconPencil,
  IconPlus,
  IconSearch,
  IconTag,
  IconTags,
} from "@tabler/icons-react";
import type { ReactNode } from "react";
import { TagPill } from "@/components/tags/TagPill";

interface Tag {
  color: string;
  count: number;
  label: string;
}

const HUES = [
  "red",
  "pink",
  "grape",
  "violet",
  "indigo",
  "blue",
  "cyan",
  "teal",
  "green",
  "lime",
  "yellow",
  "orange",
  "gray",
] as const;
const shade = (hue: (typeof HUES)[number]) => DEFAULT_THEME.colors[hue][6];
const PRESETS = HUES.map(shade);
const CUSTOM = "#8a6d3b";
const ROW_ICON = 18;
const TOUCH = 44;

const TAGS: Tag[] = [
  { color: shade("blue"), count: 12, label: "Computing" },
  { color: shade("green"), count: 21, label: "Mathematics" },
  { color: shade("orange"), count: 18, label: "Alumni" },
  { color: shade("yellow"), count: 9, label: "Community" },
  { color: shade("violet"), count: 0, label: "Investors" },
  { color: CUSTOM, count: 5, label: "Woodworking" },
];
const [, MATHEMATICS, ALUMNI, , , WOODWORKING] = TAGS;
const CLIMBING: Tag = { color: shade("pink"), count: 1, label: "Climbing" };
const MANY: Tag[] = [
  ...TAGS,
  { color: shade("cyan"), count: 40, label: "Conference in Prague, autumn 2026" },
  { color: shade("grape"), count: 2, label: "Press" },
  { color: shade("gray"), count: 3, label: "Translator" },
];
const ADA_TAGS = TAGS.slice(0, 2);

function countText(count: number) {
  if (count === 0) {
    return "No people yet";
  }
  return count === 1 ? "1 person" : `${count} people`;
}

function Pills({ size = "md", tags }: { size?: "sm" | "md"; tags: Tag[] }) {
  return (
    <Group className="tagPills" gap="xs">
      {tags.map(({ color, label }) => (
        <TagPill color={color} key={label} label={label} onClick={() => undefined} size={size} />
      ))}
    </Group>
  );
}

function TagRow({ isActive, isOn, tag }: { isActive?: boolean; isOn?: boolean; tag: Tag }) {
  return (
    <Group className="tagRow" data-active={isActive ? true : undefined} gap="sm" wrap="nowrap">
      <Checkbox aria-label={tag.label} checked={Boolean(isOn)} readOnly />
      <Group className="tagPills" flex={1} miw={0}>
        <TagPill color={tag.color} label={tag.label} size="sm" />
      </Group>
      <Text c="dimmed" size="sm">
        {countText(tag.count)}
      </Text>
      <ActionIcon aria-label={`Edit ${tag.label}`} color="gray" size={TOUCH} variant="subtle">
        <IconPencil size={ROW_ICON} />
      </ActionIcon>
    </Group>
  );
}

/** The last row of a search without an exact match. The pill shows the color that it gets. */
function CreateRow({ isActive, tag }: { isActive?: boolean; tag: Tag }) {
  return (
    <Group className="tagRow" data-active={isActive ? true : undefined} gap="sm" wrap="nowrap">
      <Center w={24}>
        <IconPlus size={20} />
      </Center>
      <Text fw={500}>Create</Text>
      <TagPill color={tag.color} label={tag.label} size="sm" />
    </Group>
  );
}

function TagSearch({ autoFocus, value = "" }: { autoFocus?: boolean; value?: string }) {
  return (
    <TextInput
      aria-label="Search or create a tag…"
      autoFocus={autoFocus}
      data-autofocus={autoFocus ? true : undefined}
      defaultValue={value}
      leftSection={<IconSearch size={16} />}
      placeholder="Search or create a tag…"
      size="md"
    />
  );
}

function TagRows({ active, on = 2, tags = TAGS }: { active?: number; on?: number; tags?: Tag[] }) {
  return (
    <div>
      {tags.map((tag, index) => (
        <TagRow isActive={index === active} isOn={index < on} key={tag.label} tag={tag} />
      ))}
    </div>
  );
}

const noop = () => undefined;
const asIs = (node: ReactNode) => node;

function Sheet({
  children,
  icon,
  onBack,
  size = "md",
  title,
}: {
  children: ReactNode;
  icon?: ReactNode;
  onBack?: boolean;
  size?: string;
  title: string;
}) {
  const back = (
    <ActionIcon aria-label="Back" color="gray" size="md" variant="subtle">
      <IconArrowLeft size={22} />
    </ActionIcon>
  );
  return (
    <Modal
      centered
      onClose={noop}
      opened
      size={size}
      title={<ModalTitle icon={onBack ? back : icon} text={title} />}
    >
      {children}
    </Modal>
  );
}

function ListSheet({
  autoFocus,
  children,
  value,
}: {
  autoFocus?: boolean;
  children: ReactNode;
  value?: string;
}) {
  return (
    <Sheet icon={<IconTags size={20} stroke={1.5} />} title="Edit tags">
      <Stack gap="sm">
        <TagSearch autoFocus={autoFocus} value={value} />
        {children}
      </Stack>
      <ModalFooter actionLabel="Done" />
    </Sheet>
  );
}

function Preview({ tag }: { tag: Tag }) {
  return (
    <Center className="tagPreview">
      <TagPill color={tag.color} label={tag.label} size="md" />
    </Center>
  );
}

/** Thirteen colors, then the custom one. It opens the color picker, with its own color if it has one. */
function ColorField({
  custom,
  wrapCustom = asIs,
  value,
}: {
  custom?: string;
  wrapCustom?: (swatch: ReactNode) => ReactNode;
  value: string;
}) {
  const isCustom = value === custom;
  const last = (
    <ColorSwatch
      aria-label="Custom color"
      className={custom ? "tagSwatch" : "tagSwatch tagSwatchEmpty"}
      color={custom ?? "transparent"}
      component="button"
      data-selected={isCustom || undefined}
      size="100%"
      style={{ "--swatch": custom }}
      withShadow={false}
    >
      <IconColorPicker color="white" size={20} />
    </ColorSwatch>
  );
  return (
    <Input.Wrapper label="Color" size="md">
      <SimpleGrid cols={7} mt={6} spacing={8} verticalSpacing={8}>
        {PRESETS.map((color) => (
          <ColorSwatch
            aria-label={color}
            className="tagSwatch"
            color={color}
            component="button"
            data-selected={color === value || undefined}
            key={color}
            size="100%"
            style={{ "--swatch": color }}
            withShadow={false}
          >
            {color === value ? <IconCheck color="white" size={20} stroke={3} /> : null}
          </ColorSwatch>
        ))}
        {wrapCustom(last)}
      </SimpleGrid>
    </Input.Wrapper>
  );
}

function EditorFields({
  wrapCustom,
  error,
  tag,
  custom,
}: {
  custom?: string;
  wrapCustom?: (swatch: ReactNode) => ReactNode;
  error?: string;
  tag: Tag;
}) {
  return (
    <Stack gap="md">
      <Preview tag={tag} />
      <TextInput
        defaultValue={tag.label}
        description={`Changes show on all ${tag.count} people with this tag.`}
        error={error}
        label="Name"
        size="md"
      />
      <ColorField custom={custom} value={tag.color} wrapCustom={wrapCustom} />
      <InputBase
        component="button"
        label="People with this tag"
        leftSection={
          <Avatar.Group spacing={6}>
            {["Ada Lovelace", "Charles Babbage", "Mary Somerville"].map((name) => (
              <Avatar color="initials" key={name} name={name} radius="xl" size="sm" />
            ))}
          </Avatar.Group>
        }
        leftSectionWidth={98}
        pointer
        rightSection={<IconChevronRight size={18} />}
        size="md"
        type="button"
      >
        {countText(tag.count)}
      </InputBase>
    </Stack>
  );
}

function EditorSheet({
  children,
  ...fields
}: {
  children?: ReactNode;
  custom?: string;
  wrapCustom?: (swatch: ReactNode) => ReactNode;
  error?: string;
  isPhone?: boolean;
  tag: Tag;
}) {
  const { isPhone = true, ...rest } = fields;
  return (
    <Sheet icon={<IconTag size={20} stroke={1.5} />} onBack={isPhone} title="Edit tag">
      <EditorFields {...rest} />
      <ModalFooter
        actionLabel="Save"
        cancelLabel="Cancel"
        dangerLabel="Delete"
        onCancel={noop}
        onDanger={noop}
      />
      {children}
    </Sheet>
  );
}

/** `code` is what the person typed. It can differ from the color while it is not valid. */
function CustomColor({ code, color, error }: { code?: string; color: string; error?: string }) {
  return (
    <Stack gap="md">
      <ColorPicker format="hex" fullWidth size="lg" value={color} />
      <TextInput
        defaultValue={code ?? color}
        error={error}
        label="Color code"
        leftSection={<ColorSwatch color={color} size={20} withShadow={false} />}
        size="md"
      />
    </Stack>
  );
}

function CustomColorSheet({ code, error, tag }: { code?: string; error?: string; tag: Tag }) {
  return (
    <Sheet onBack title="Custom color">
      <Stack gap="md">
        <Preview tag={tag} />
        <CustomColor code={code} color={tag.color} error={error} />
      </Stack>
      <ModalFooter actionDisabled={Boolean(error)} actionLabel="Use this color" />
    </Sheet>
  );
}

export type { Tag };
export {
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
  TagRow,
  TagRows,
  TagSearch,
  WOODWORKING,
};
