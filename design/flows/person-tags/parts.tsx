/** Sample data and the parts that the phone and the desktop share, built from our components. */
import { Checkbox } from "@bondery/mantine-next/Checkbox";
import { ModalFooter, ModalTitle } from "@bondery/mantine-next/Modal";
import { PersonAvatarGroup } from "@bondery/mantine-next/nextjs/PersonAvatarGroup";
import {
  ActionIcon,
  Button,
  Center,
  ColorInput,
  ColorPicker,
  ColorSwatch,
  DEFAULT_THEME,
  Group,
  Input,
  isLightColor,
  Modal,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import {
  IconArrowLeft,
  IconCheck,
  IconPalette,
  IconPencil,
  IconPlus,
  IconSearch,
  IconTag,
  IconTagPlus,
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
/** A lighter custom color than this gets a black check. */
const LIGHT_COLOR = 0.6;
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

/** The last row. It opens the form for a new tag, with the text of the search as the name. */
function CreateRow({ isActive, label }: { isActive?: boolean; label?: string }) {
  return (
    <Group className="tagRow" data-active={isActive ? true : undefined} gap="sm" wrap="nowrap">
      <Center w={24}>
        <IconPlus size={20} />
      </Center>
      <Text fw={500}>{label ? `Create new tag "${label}"` : "Create new tag"}</Text>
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
      <CreateRow />
    </div>
  );
}

const noop = () => undefined;
const asIs = (node: ReactNode) => node;

function Sheet({
  children,
  icon,
  size = "md",
  title,
}: {
  children: ReactNode;
  icon: ReactNode;
  size?: string;
  title: string;
}) {
  return (
    <Modal
      centered
      onClose={noop}
      opened
      size={size}
      title={<ModalTitle icon={icon} text={title} />}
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

/**
 * Thirteen colors, then the color wheel, which opens the color picker. The wheel shows the custom
 * color in its center, also while another color is selected.
 */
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
      className="tagSwatch tagWheel"
      color={custom ?? "white"}
      component="button"
      data-custom={custom ? true : undefined}
      data-selected={isCustom || undefined}
      size="100%"
      style={{ "--swatch": custom }}
      withShadow={false}
    >
      {isCustom ? (
        <IconCheck
          color={isLightColor(value, LIGHT_COLOR) ? "black" : "white"}
          size={18}
          stroke={3}
        />
      ) : null}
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

const SAMPLE_PEOPLE = [
  { avatar: null, firstName: "Ada", id: "ada", lastName: "Lovelace" },
  { avatar: null, firstName: "Charles", id: "charles", lastName: "Babbage" },
  { avatar: null, firstName: "Mary", id: "mary", lastName: "Somerville" },
];

/** The faces and the count, as on a group card. */
function PeopleField({ count }: { count: number }) {
  return (
    <Stack gap={4}>
      <Text fw={500} size="md">
        People with this tag
      </Text>
      <Group gap="sm" justify="space-between" wrap="nowrap">
        <Group gap="sm" wrap="nowrap">
          {count > 0 ? (
            <PersonAvatarGroup
              people={SAMPLE_PEOPLE.slice(0, count)}
              size="sm"
              totalCount={count}
            />
          ) : null}
          <Text c="dimmed" size="sm">
            {countText(count)}
          </Text>
        </Group>
        <Button mih="2.75rem" mr="-1.125rem" size="sm" variant="subtle">
          {count > 0 ? "Edit" : "Add people"}
        </Button>
      </Group>
    </Stack>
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
      <TextInput defaultValue={tag.label} error={error} label="Name" size="md" />
      <ColorField custom={custom} value={tag.color} wrapCustom={wrapCustom} />
      <PeopleField count={tag.count} />
    </Stack>
  );
}

function EditorSheet({
  children,
  isNew,
  ...fields
}: {
  isNew?: boolean;
  children?: ReactNode;
  custom?: string;
  wrapCustom?: (swatch: ReactNode) => ReactNode;
  error?: string;
  tag: Tag;
}) {
  return (
    <Sheet
      icon={isNew ? <IconTagPlus size={20} stroke={1.5} /> : <IconTag size={20} stroke={1.5} />}
      title={isNew ? "Create tag" : "Edit tag"}
    >
      <EditorFields {...fields} />
      <ModalFooter
        actionLabel={isNew ? "Create" : "Save"}
        cancelLabel="Cancel"
        onCancel={noop}
        {...(isNew ? {} : { dangerLabel: "Delete", onDanger: noop })}
      />
      {children}
    </Sheet>
  );
}

/** `code` is what the person typed or pasted: another format, or a code that is not valid. */
function CustomColor({ code, color, error }: { code?: string; color: string; error?: string }) {
  return (
    <Stack gap="md">
      <ColorPicker format="hex" fullWidth size="lg" value={color} />
      <ColorInput
        defaultValue={code ?? color}
        description={error ? undefined : "Paste a HEX, RGB or HSL code."}
        error={error}
        fixOnBlur={false}
        label="Color code"
        leftSection={<ColorSwatch color={color} size={20} withShadow={false} />}
        size="md"
        withPicker={false}
      />
    </Stack>
  );
}

function CustomColorSheet({ code, error, tag }: { code?: string; error?: string; tag: Tag }) {
  return (
    <Sheet icon={<IconPalette size={20} stroke={1.5} />} title="Custom color">
      <Stack gap="md">
        <Preview tag={tag} />
        <CustomColor code={code} color={tag.color} error={error} />
      </Stack>
      <ModalFooter
        actionDisabled={Boolean(error)}
        actionLabel="Use this color"
        backLabel="Back"
        backLeftSection={<IconArrowLeft size={16} />}
        onBack={noop}
      />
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
