"use client";

import { BonderyDynamicLogotype } from "@bondery/branding/react";
import { isFeatureAvailable } from "@bondery/helpers/features/client";
import { WEBAPP_NAME, WEBAPP_ROUTES } from "@bondery/helpers/globals/paths";
import { AnchorLink, PhotoAvatar } from "@bondery/mantine-next";
import { Box, Group, SegmentedControl, Stack, Text, Tooltip } from "@mantine/core";
import { useHover } from "@mantine/hooks";
import { spotlight } from "@mantine/spotlight";
import {
  type Icon,
  IconArrowMerge,
  IconCategory,
  IconHeartHandshake,
  IconHome,
  IconMap2,
  IconMessageCircle,
  IconSearch,
  IconSettings,
  IconTimelineEventText,
  IconUser,
  IconUsersGroup,
} from "@tabler/icons-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { isChatRoute } from "@/lib/chat/isChatRoute";
import { readLastBrowsePath, rememberBrowsePath } from "@/lib/chat/lastBrowsePath";
import { CommandShortcutHint } from "@/lib/commands";
import { useAppNavigationTranslations } from "@/lib/i18n/generated/hooks";
import {
  type AppNavLabelKey,
  type AppNavLinkDef,
  chatAppNavLink,
  primaryAppNavLinks,
  secondaryAppNavLinks,
} from "@/lib/navigation/appNavLinks";
import { routeAssert } from "@/lib/navigation/route/assert";
import { useWebappRuntimeConfig } from "@/lib/platform/runtimeConfig.client";
import {
  NAV_LINK_ITEM_BORDER_RADIUS,
  NavLinkItem,
  SIDEBAR_NAV_STACK_CLASSNAME,
} from "./NavLinkItem";
import { SidebarChatPanel } from "./SidebarChatPanel";

const navIcons: Record<AppNavLabelKey, Icon> = {
  Chat: IconMessageCircle,
  FixAndMerge: IconArrowMerge,
  Groups: IconUsersGroup,
  Home: IconHome,
  Interactions: IconTimelineEventText,
  KeepInTouch: IconHeartHandshake,
  Map: IconMap2,
  People: IconUser,
  Settings: IconSettings,
};

type NavigationLinkDef = AppNavLinkDef & { icon: Icon };

function withIcons(links: AppNavLinkDef[]): NavigationLinkDef[] {
  return links.map((link) => ({ ...link, icon: navIcons[link.labelKey] }));
}

const SIDEBAR_MODE_BROWSE = "browse";
const SIDEBAR_MODE_CHAT = "chat";

interface NavigationSidebarContentProps {
  avatarUrl: string | null;
  collapsed: boolean;
  hasActiveMergeRecommendations: boolean;
  hasOverdueKeepInTouch: boolean;
  isMobileOverlay?: boolean;
  onExpandSidebar: () => void;
  onSearchActivate?: () => void;
  userName: string;
}

type ChatNavLinkItemProps = {
  active: boolean;
  chatLink: ResolvedNavigationLink | null;
  collapsed: boolean;
};

/**
 * The chat entry point as a link, absent on a deployment that offers no AI chat.
 *
 * The absence is a component rather than an inline conditional so the sidebar body reads the
 * same whether or not the deployment has chat.
 */
function ChatNavLink({ active, chatLink, collapsed }: ChatNavLinkItemProps) {
  if (!chatLink) {
    return null;
  }

  return (
    <NavLinkItem
      active={active}
      collapsed={collapsed}
      href={chatLink.href}
      icon={chatLink.icon}
      label={chatLink.label}
    />
  );
}

/** The collapsed sidebar's chat entry point, which expands the sidebar instead of navigating. */
function CollapsedChatNavLink({
  active,
  chatLink,
  collapsed,
  onClick,
}: ChatNavLinkItemProps & { onClick: (chatHref: ResolvedNavigationLink["href"]) => void }) {
  if (!chatLink) {
    return null;
  }

  const { href } = chatLink;

  return (
    <NavLinkItem
      active={active}
      collapsed={collapsed}
      icon={chatLink.icon}
      label={chatLink.label}
      onClick={() => onClick(href)}
    />
  );
}

export const primaryLinkDefs = withIcons(primaryAppNavLinks);
export const secondaryLinkDefs = withIcons(secondaryAppNavLinks);
export const chatLinkDef: NavigationLinkDef = {
  ...chatAppNavLink,
  icon: navIcons.Chat,
};

export type ResolvedNavigationLink = NavigationLinkDef & { label: string };

/**
 * The navigation this deployment can offer.
 *
 * A link whose feature is not available is dropped rather than disabled, and `chatLink` is null
 * for the same reason. Availability is fixed for the life of the API process, so nothing moves
 * under the pointer: the list is the same on every render.
 */
export function useAppNavigationLinks(): {
  chatLink: ResolvedNavigationLink | null;
  primaryLinks: ResolvedNavigationLink[];
  secondaryLinks: ResolvedNavigationLink[];
} {
  const t = useAppNavigationTranslations();
  const { features } = useWebappRuntimeConfig();

  const resolve = (defs: NavigationLinkDef[]): ResolvedNavigationLink[] =>
    defs
      .map((link) => ({
        ...link,
        label: t(link.labelKey),
      }))
      .filter((link) => !link.feature || isFeatureAvailable(features, link.feature));

  const [chatLink] = resolve([chatLinkDef]);

  return {
    chatLink: chatLink ?? null,
    primaryLinks: resolve(primaryLinkDefs),
    secondaryLinks: resolve(secondaryLinkDefs),
  };
}

export function NavigationSidebarContent({
  userName,
  avatarUrl,
  hasActiveMergeRecommendations,
  hasOverdueKeepInTouch,
  collapsed,
  isMobileOverlay = false,
  onExpandSidebar,
  onSearchActivate,
}: NavigationSidebarContentProps) {
  const pathname = usePathname();
  const router = useRouter();
  const t = useAppNavigationTranslations();
  const { chatLink, primaryLinks, secondaryLinks } = useAppNavigationLinks();
  const isMyselfActive = pathname === WEBAPP_ROUTES.MYSELF;
  const [chatModePending, setChatModePending] = useState(false);
  // No chat link means this deployment has no AI chat, so there is no chat mode to be in.
  const isChat = chatLink !== null && (isChatRoute(pathname) || chatModePending);
  const sidebarScrollsWithChatList = !isMobileOverlay && !collapsed && isChat;
  const { hovered: userCardHovered, ref: userCardRef } = useHover<HTMLDivElement>();

  useEffect(() => {
    rememberBrowsePath(pathname);
  }, [pathname]);

  // The pending flag ends when navigation reaches the chat route. Adjusting it while
  // rendering avoids an extra render pass after an effect.
  const [previousPathname, setPreviousPathname] = useState(pathname);
  if (pathname !== previousPathname) {
    setPreviousPathname(pathname);
    if (isChatRoute(pathname)) {
      setChatModePending(false);
    }
  }

  function handleCollapsedChatClick(chatHref: ResolvedNavigationLink["href"]) {
    onExpandSidebar();
    if (!isChatRoute(pathname)) {
      setChatModePending(true);
      router.push(chatHref);
    }
  }

  function handleModeChange(value: string) {
    if (value === SIDEBAR_MODE_CHAT) {
      if (!isChatRoute(pathname)) {
        setChatModePending(true);
        router.push(routeAssert(WEBAPP_ROUTES.CHAT));
      }
      return;
    }

    setChatModePending(false);
    if (isChatRoute(pathname)) {
      router.push(readLastBrowsePath());
    }
  }

  const resolveBackgroundColor = () => {
    if (isMyselfActive) {
      return "var(--mantine-primary-color-filled)";
    }
    if (userCardHovered) {
      return "var(--mantine-primary-color-light-hover)";
    }
    return "transparent";
  };
  const resolveValue = () => {
    if (isMobileOverlay) {
      return (
        <Stack className={SIDEBAR_NAV_STACK_CLASSNAME}>
          <ChatNavLink active={isChatRoute(pathname)} chatLink={chatLink} collapsed={collapsed} />
          {primaryLinks.map((link) => (
            <NavLinkItem
              active={pathname === link.href}
              collapsed={collapsed}
              href={link.href}
              icon={link.icon}
              key={link.href}
              label={link.label}
              showIndicator={link.href === WEBAPP_ROUTES.KEEP_IN_TOUCH && hasOverdueKeepInTouch}
            />
          ))}
        </Stack>
      );
    }
    if (collapsed) {
      return (
        <Stack className={SIDEBAR_NAV_STACK_CLASSNAME}>
          <CollapsedChatNavLink
            active={isChat}
            chatLink={chatLink}
            collapsed={collapsed}
            onClick={handleCollapsedChatClick}
          />
          {primaryLinks.map((link) => (
            <NavLinkItem
              active={pathname === link.href}
              collapsed={collapsed}
              href={link.href}
              icon={link.icon}
              key={link.href}
              label={link.label}
              showIndicator={link.href === WEBAPP_ROUTES.KEEP_IN_TOUCH && hasOverdueKeepInTouch}
            />
          ))}
        </Stack>
      );
    }
    if (isChat) {
      return <SidebarChatPanel />;
    }
    return (
      <Stack className={SIDEBAR_NAV_STACK_CLASSNAME}>
        {primaryLinks.map((link) => (
          <NavLinkItem
            active={pathname === link.href}
            collapsed={collapsed}
            href={link.href}
            icon={link.icon}
            key={link.href}
            label={link.label}
            showIndicator={link.href === WEBAPP_ROUTES.KEEP_IN_TOUCH && hasOverdueKeepInTouch}
          />
        ))}
      </Stack>
    );
  };
  return (
    <Box
      style={{
        display: "flex",
        flexDirection: "column",
        // Browse/collapsed: fixed column height so `mt="auto"` footer pinning and nav `Stack` gap stay correct.
        // Expanded chat: grow with sessions; navbar scrolls (no nested ScrollArea — avoids hover scale clip).
        ...(sidebarScrollsWithChatList ? { minHeight: "100%" } : { height: "100%" }),
        ...(isMobileOverlay ? { paddingBottom: "env(safe-area-inset-bottom, 0px)" } : {}),
      }}
    >
      {/* Logo — SVG clip keeps the icon anchored when collapsing. On Home the phone top bar
          already has the logotype. */}
      {!(isMobileOverlay && pathname === WEBAPP_ROUTES.HOME) && (
        <Group justify="flex-start" mb="md">
          <AnchorLink href={routeAssert(WEBAPP_ROUTES.DEFAULT_PAGE_AFTER_LOGIN)} underline="never">
            <Box darkHidden dir="ltr">
              <BonderyDynamicLogotype
                height={36}
                text={collapsed ? undefined : WEBAPP_NAME}
                theme="light"
              />
            </Box>
            <Box dir="ltr" lightHidden>
              <BonderyDynamicLogotype
                height={36}
                text={collapsed ? undefined : WEBAPP_NAME}
                theme="dark"
              />
            </Box>
          </AnchorLink>
        </Group>
      )}

      {/* Search / command palette trigger */}
      <Box mb="xs">
        <NavLinkItem
          bordered
          collapsed={collapsed}
          dimLabel
          icon={IconSearch}
          label={t("Search")}
          onClick={() => {
            if (onSearchActivate) {
              onSearchActivate();
              return;
            }
            spotlight.open();
          }}
          rightSection={
            isMobileOverlay ? undefined : <CommandShortcutHint commandId="command-palette" />
          }
        />
      </Box>

      {!isMobileOverlay && !collapsed && chatLink && (
        <Box mb="xs">
          <SegmentedControl
            data={[
              {
                label: (
                  <Group gap={4} justify="center" wrap="nowrap">
                    <IconCategory size={14} />
                    <span>{t("Browse")}</span>
                  </Group>
                ),
                value: SIDEBAR_MODE_BROWSE,
              },
              {
                label: (
                  <Group gap={4} justify="center" wrap="nowrap">
                    <IconMessageCircle size={14} />
                    <span>{t("ChatMode")}</span>
                  </Group>
                ),
                value: SIDEBAR_MODE_CHAT,
              },
            ]}
            fullWidth
            onChange={handleModeChange}
            size="sm"
            styles={{
              label: { overflow: "hidden" },
            }}
            value={isChat ? SIDEBAR_MODE_CHAT : SIDEBAR_MODE_BROWSE}
          />
        </Box>
      )}

      {resolveValue()}

      {/* Secondary navigation links */}
      <Stack className={SIDEBAR_NAV_STACK_CLASSNAME} mb="xs" mt="auto" style={{ flexShrink: 0 }}>
        {secondaryLinks.map((link) => (
          <NavLinkItem
            active={pathname === link.href || pathname.startsWith(`${link.href}/`)}
            collapsed={collapsed}
            href={link.href}
            icon={link.icon}
            key={link.href}
            label={link.label}
            showIndicator={
              link.href === WEBAPP_ROUTES.FIX_CONTACTS && hasActiveMergeRecommendations
            }
          />
        ))}
      </Stack>

      {/* User card — mirrors NavLinkItem structure exactly: same ITEM_PADDING,
          same justify=flex-start, Avatar replaces the icon. */}
      <Box mb="xs">
        <Tooltip
          disabled={!collapsed}
          label={t("MyselfGreeting", { name: userName })}
          position="right"
        >
          <Group
            aria-current={isMyselfActive ? "page" : undefined}
            // Same reasoning as NavLinkItem: active state = background color only.
            // button-scale-effect-active would apply brightness(0.9) permanently.
            className="button-scale-effect"
            gap="sm"
            justify="flex-start"
            ref={userCardRef}
            renderRoot={(props) => <Link href={routeAssert(WEBAPP_ROUTES.MYSELF)} {...props} />}
            style={{
              // No inline transition — the button-scale-effect CSS class already
              // defines transition for transform, filter, AND background-color.
              // An inline override here would cause transform/filter to snap
              // instantly (no animation) because inline styles beat CSS classes.
              backgroundColor: resolveBackgroundColor(),
              borderRadius: NAV_LINK_ITEM_BORDER_RADIUS,
              color: isMyselfActive ? "white" : "inherit",
              paddingBottom: "var(--mantine-spacing-xs)",
              paddingInlineEnd: "var(--sidebar-icon-pl)",
              paddingInlineStart: "var(--sidebar-icon-pl)",
              paddingTop: "var(--mantine-spacing-xs)",
              textDecoration: "none",
              width: "100%",
            }}
            wrap="nowrap"
          >
            {/* Icon-slot wrapper: same 20px width as every NavLinkItem icon so the
                avatar is visually centred in collapsed state and column-aligned
                in expanded state. The avatar (sm = 26px) visually overflows
                by 3px per side, which is fine for a round avatar. */}
            <Box
              style={{
                alignItems: "center",
                display: "flex",
                flexShrink: 0,
                justifyContent: "center",
                overflow: "visible",
                width: "var(--sidebar-nav-icon-size)",
              }}
            >
              <PhotoAvatar name={userName} radius="xl" size="sm" src={avatarUrl ?? undefined} />
            </Box>
            {!collapsed && (
              <Text
                c={isMyselfActive ? "white" : undefined}
                fw={500}
                size="sm"
                style={{
                  flex: 1,
                  lineHeight: 1.2,
                  minWidth: 0,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {userName}
              </Text>
            )}
          </Group>
        </Tooltip>
      </Box>
    </Box>
  );
}
