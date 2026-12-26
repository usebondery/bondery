import type { TablerIcon } from "@tabler/icons-react";
import {
  IconAddressBook,
  IconAdjustmentsHorizontal,
  IconAlertCircle,
  IconAppWindow,
  IconArchive,
  IconArrowsExchange,
  IconBell,
  IconBook,
  IconBoxMultiple,
  IconBrandApple,
  IconBrandChrome,
  IconBrandGoogle,
  IconBrandNextcloud,
  IconBrandOffice,
  IconCalendar,
  IconCircleArrowUp,
  IconCloud,
  IconCode,
  IconContainer,
  IconCreditCard,
  IconDeviceDesktop,
  IconDeviceMobile,
  IconDevices,
  IconDownload,
  IconFileExport,
  IconFileImport,
  IconGauge,
  IconGitMerge,
  IconGraph,
  IconHeartbeat,
  IconHeartHandshake,
  IconHistory,
  IconHome,
  IconKey,
  IconLanguage,
  IconLifebuoy,
  IconListCheck,
  IconMail,
  IconMap,
  IconMapPin,
  IconMessage,
  IconNetwork,
  IconPencil,
  IconPuzzle,
  IconRefresh,
  IconRobot,
  IconRocket,
  IconRoute,
  IconSearch,
  IconServer,
  IconSettings,
  IconShield,
  IconSparkles,
  IconStack2,
  IconTags,
  IconTerminal,
  IconUpload,
  IconUser,
  IconUserCircle,
  IconUsers,
  IconWebhook,
} from "@tabler/icons-react";
import { type SimpleIcon, siModelcontextprotocol, siProtonmail, siThunderbird } from "simple-icons";

/**
 * Icons a docs page or folder can name. The key is the `icon` value in page
 * frontmatter or in `meta.json`, written without the `Icon` prefix.
 *
 * The allow-list keeps the docs bundle small: only the icons below are imported.
 * Add an entry when a new page needs an icon that is not here yet.
 *
 * Choose an icon in this order: a Tabler icon for the exact brand (`BrandApple`), then a
 * Simple Icons logo (`SIMPLE_ICONS` below), then a generic Tabler icon.
 *
 * This file has no `"use client"` directive, so server code can read the map
 * (the Fumadocs loader validates names with it when it builds the page tree).
 */
export const DOCS_ICONS = {
  AddressBook: IconAddressBook,
  AdjustmentsHorizontal: IconAdjustmentsHorizontal,
  AlertCircle: IconAlertCircle,
  AppWindow: IconAppWindow,
  Archive: IconArchive,
  ArrowsExchange: IconArrowsExchange,
  Bell: IconBell,
  Book: IconBook,
  BoxMultiple: IconBoxMultiple,
  BrandApple: IconBrandApple,
  BrandChrome: IconBrandChrome,
  BrandGoogle: IconBrandGoogle,
  BrandNextcloud: IconBrandNextcloud,
  BrandOffice: IconBrandOffice,
  Calendar: IconCalendar,
  CircleArrowUp: IconCircleArrowUp,
  Cloud: IconCloud,
  Code: IconCode,
  Container: IconContainer,
  CreditCard: IconCreditCard,
  DeviceDesktop: IconDeviceDesktop,
  DeviceMobile: IconDeviceMobile,
  Devices: IconDevices,
  Download: IconDownload,
  FileExport: IconFileExport,
  FileImport: IconFileImport,
  Gauge: IconGauge,
  GitMerge: IconGitMerge,
  Graph: IconGraph,
  Heartbeat: IconHeartbeat,
  HeartHandshake: IconHeartHandshake,
  History: IconHistory,
  Home: IconHome,
  Key: IconKey,
  Language: IconLanguage,
  Lifebuoy: IconLifebuoy,
  ListCheck: IconListCheck,
  Mail: IconMail,
  Map: IconMap,
  MapPin: IconMapPin,
  Message: IconMessage,
  Network: IconNetwork,
  Pencil: IconPencil,
  Puzzle: IconPuzzle,
  Refresh: IconRefresh,
  Robot: IconRobot,
  Rocket: IconRocket,
  Route: IconRoute,
  Search: IconSearch,
  Server: IconServer,
  Settings: IconSettings,
  Shield: IconShield,
  Sparkles: IconSparkles,
  Stack2: IconStack2,
  Tags: IconTags,
  Terminal: IconTerminal,
  Upload: IconUpload,
  User: IconUser,
  UserCircle: IconUserCircle,
  Users: IconUsers,
  Webhook: IconWebhook,
} as const satisfies Record<string, TablerIcon>;

/** Prefix that marks a Simple Icons name in `icon`, for example `si:Protonmail`. */
export const SIMPLE_ICON_PREFIX = "si:";

/**
 * Brand logos from Simple Icons (https://simpleicons.org, CC0), for products that Tabler has
 * no logo for. The key is the package export without the leading `si`
 * (`siProtonmail` becomes `Protonmail`). A page names one as `icon: si:Protonmail`.
 *
 * Each logo is one path in a 24 by 24 box. It takes the colour of the surrounding text.
 * Use a logo only to name the real product a page covers. Each logo is a trademark of its
 * owner, and Bondery is not affiliated with or endorsed by any of them:
 * - `Modelcontextprotocol`: the Model Context Protocol logo, used on the MCP pages.
 * - `Protonmail`: Proton Mail is a trademark of Proton AG.
 * - `Thunderbird`: Thunderbird is a trademark of the Mozilla Foundation.
 *
 * Use a mark that is roughly square. A wide wordmark such as `siSamsung` shrinks to an unreadable
 * line in the 18 pixel sidebar slot.
 *
 * Import each icon by name so the bundle holds only these.
 */
export const SIMPLE_ICONS = {
  Modelcontextprotocol: siModelcontextprotocol,
  Protonmail: siProtonmail,
  Thunderbird: siThunderbird,
} as const satisfies Record<string, SimpleIcon>;

/** A key of `SIMPLE_ICONS`, without the `si:` prefix. */
export type SimpleIconName = keyof typeof SIMPLE_ICONS;

/** A Simple Icons name as written in `icon`, with the `si:` prefix. */
export type PrefixedSimpleIconName = `${typeof SIMPLE_ICON_PREFIX}${SimpleIconName}`;

/** A name that `DOCS_ICONS` or `SIMPLE_ICONS` holds. */
export type DocsIconName = keyof typeof DOCS_ICONS | PrefixedSimpleIconName;

/** True when `name` is a Simple Icons name with the `si:` prefix that `SIMPLE_ICONS` holds. */
export function isSimpleIconName(name: string): name is PrefixedSimpleIconName {
  return (
    name.startsWith(SIMPLE_ICON_PREFIX) &&
    Object.hasOwn(SIMPLE_ICONS, name.slice(SIMPLE_ICON_PREFIX.length))
  );
}

/** The Simple Icons logo for a prefixed name such as `si:Protonmail`. */
export function getSimpleIcon(name: PrefixedSimpleIconName): SimpleIcon {
  return SIMPLE_ICONS[name.slice(SIMPLE_ICON_PREFIX.length) as SimpleIconName];
}

/**
 * True when `name` is a key of `DOCS_ICONS` or a prefixed key of `SIMPLE_ICONS`. Own keys only,
 * so `toString` is not a name. A bare Simple Icons name such as `Protonmail` is not one.
 */
export function isDocsIconName(name: string): name is DocsIconName {
  return Object.hasOwn(DOCS_ICONS, name) || isSimpleIconName(name);
}
