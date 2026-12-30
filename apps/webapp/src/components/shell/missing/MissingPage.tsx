"use client";

import { WEBAPP_ROUTES } from "@bondery/helpers/globals/paths";
import { ButtonLink } from "@bondery/mantine-next";
import { Box, Text } from "@mantine/core";
import {
  IconHome,
  IconMessageCirclePlus,
  IconSettings,
  IconUser,
  IconUsersGroup,
} from "@tabler/icons-react";
import {
  useAppNavigationTranslations,
  useMissingPageTranslations,
} from "@/lib/i18n/generated/hooks";
import { routeAssert } from "@/lib/navigation/route/assert";
import { PhoneTitleBar } from "../PhoneTitleBar";
import { MessagePage } from "./MessagePage";

const BUTTON_ICON_SIZE = 20;

/** `bar` is the title in the phone top bar. Without one the logo stays there. */
const PAGES = {
  chat: {
    action: "ChatAction",
    bar: "Chat",
    href: WEBAPP_ROUTES.CHAT,
    icon: IconMessageCirclePlus,
    text: "ChatText",
    title: "ChatTitle",
  },
  group: {
    action: "GroupAction",
    bar: "Groups",
    href: WEBAPP_ROUTES.GROUPS,
    icon: IconUsersGroup,
    text: "GroupText",
    title: "GroupTitle",
  },
  page: {
    action: "PageAction",
    bar: undefined,
    href: WEBAPP_ROUTES.HOME,
    icon: IconHome,
    text: "PageText",
    title: "PageTitle",
  },
  person: {
    action: "PersonAction",
    bar: "People",
    href: WEBAPP_ROUTES.PEOPLE,
    icon: IconUser,
    text: "PersonText",
    title: "PersonTitle",
  },
  settings: {
    action: "SettingsAction",
    bar: "Settings",
    href: WEBAPP_ROUTES.SETTINGS,
    icon: IconSettings,
    text: "SettingsText",
    title: "PageTitle",
  },
} as const;

interface MissingPageProps {
  /** For an address outside the app shell, where there is no menu. */
  isStandalone?: boolean;
  kind: keyof typeof PAGES;
}

/**
 * "Not found" for one kind of page. It stays at the address, so a person can check the link.
 * The words never tell if an item was deleted or belongs to another account.
 */
export function MissingPage({ isStandalone = false, kind }: MissingPageProps) {
  const t = useMissingPageTranslations();
  const tNavigation = useAppNavigationTranslations();
  const { action, bar, href, icon: ActionIcon, text, title } = PAGES[kind];

  return (
    <>
      {bar ? (
        <Box hiddenFrom="sm">
          <PhoneTitleBar>
            <Text fw={600} size="lg" truncate>
              {tNavigation(bar)}
            </Text>
          </PhoneTitleBar>
        </Box>
      ) : null}
      <MessagePage
        action={
          <ButtonLink
            href={routeAssert(href)}
            leftSection={<ActionIcon size={BUTTON_ICON_SIZE} />}
            radius="xl"
            size="md"
          >
            {t(action)}
          </ButtonLink>
        }
        art={kind}
        isStandalone={isStandalone}
        text={t(isStandalone ? "PageTextWithoutMenu" : text)}
        title={t(title)}
      />
    </>
  );
}
