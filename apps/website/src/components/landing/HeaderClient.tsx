"use client";

import { SOCIAL_LINKS, WEBSITE_ROUTES } from "@bondery/helpers";
import { AnchorLink, type AppHref, ButtonLink, hrefAssert } from "@bondery/mantine-next";
import { Box, Burger, Flex, Group, Paper, Stack } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { IconBrandGithub, IconTopologyStar } from "@tabler/icons-react";
import {
  type ReactElement,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Logo } from "@/components/Logo";
import { SiteDrawer } from "@/components/SiteDrawer";
import { siteFrameProps } from "@/components/site-shell";
import { useWebsiteLandingTranslations } from "@/lib/i18n/generated/hooks";
import { routeAssert } from "@/lib/navigation/route/assert";

type HeaderNavLink = { href: AppHref; label: string };

type HeaderClientProps = {
  featuresHref: AppHref;
  initialStars: number;
  pricingHref: AppHref;
  webappUrl: string;
};

type HeaderDesktopRowProps = {
  fill: boolean;
  loginHref: AppHref;
  loginLabel: string;
  navAriaLabel: string;
  navLinks: HeaderNavLink[];
  stars: number;
};

const MEASURE_STYLE = {
  left: 0,
  pointerEvents: "none",
  position: "absolute",
  top: 0,
  visibility: "hidden",
  width: "max-content",
} as const;

function HeaderDesktopRow({
  fill,
  loginHref,
  loginLabel,
  navAriaLabel,
  navLinks,
  stars,
}: HeaderDesktopRowProps): ReactElement {
  const sideFlex = fill ? 1 : "0 0 auto";

  return (
    <Flex align="center" gap="xl" px="md" wrap="nowrap">
      <Box style={{ flex: sideFlex }}>
        <Logo size={32} />
      </Box>

      <Group aria-label={navAriaLabel} component="nav" gap="xl" style={{ flex: "0 0 auto" }}>
        {navLinks.map((link) => (
          <AnchorLink c="var(--mantine-color-default-color)" href={link.href} key={link.label}>
            {link.label}
          </AnchorLink>
        ))}
      </Group>

      <Flex
        align="center"
        gap="md"
        justify={fill ? "flex-end" : "flex-start"}
        style={{ flex: sideFlex }}
      >
        <ButtonLink
          href={SOCIAL_LINKS.github}
          leftSection={<IconBrandGithub size={20} />}
          target="_blank"
          variant="default"
        >
          {stars.toLocaleString()}
        </ButtonLink>

        <ButtonLink
          href={loginHref}
          leftSection={<IconTopologyStar size={20} />}
          radius="xl"
          size="md"
        >
          {loginLabel}
        </ButtonLink>
      </Flex>
    </Flex>
  );
}

function HeaderCompactRow({
  closeLabel,
  drawerOpened,
  onToggle,
  openLabel,
}: {
  closeLabel: string;
  drawerOpened: boolean;
  onToggle: () => void;
  openLabel: string;
}): ReactElement {
  return (
    <Flex align="center" justify="space-between" px="md">
      <Logo size={32} />
      <Burger
        aria-label={drawerOpened ? closeLabel : openLabel}
        onClick={onToggle}
        opened={drawerOpened}
      />
    </Flex>
  );
}

function HeaderDrawer({
  closeDrawer,
  closeMenuLabel,
  drawerOpened,
  hiddenFrom,
  loginHref,
  loginLabel,
  navAriaLabel,
  navLinks,
  navigationTitle,
  stars,
}: {
  closeDrawer: () => void;
  closeMenuLabel: string;
  drawerOpened: boolean;
  hiddenFrom: "sm" | undefined;
  loginHref: AppHref;
  loginLabel: string;
  navAriaLabel: string;
  navLinks: HeaderNavLink[];
  navigationTitle: string;
  stars: number;
}): ReactElement {
  return (
    <SiteDrawer
      closeLabel={closeMenuLabel}
      contentAriaLabel={navigationTitle}
      hiddenFrom={hiddenFrom}
      onClose={closeDrawer}
      opened={drawerOpened}
    >
      <Flex aria-label={navAriaLabel} component="nav" direction="column" gap="lg">
        {navLinks.map((link) => (
          <AnchorLink
            c="var(--mantine-color-default-color)"
            href={link.href}
            key={link.label}
            onClick={closeDrawer}
            size="lg"
          >
            {link.label}
          </AnchorLink>
        ))}

        <Stack gap="xs">
          <ButtonLink
            fullWidth
            href={SOCIAL_LINKS.github}
            leftSection={<IconBrandGithub size={20} />}
            target="_blank"
            variant="default"
          >
            {stars.toLocaleString()}
          </ButtonLink>

          <ButtonLink
            fullWidth
            href={loginHref}
            leftSection={<IconTopologyStar size={20} />}
            size="md"
          >
            {loginLabel}
          </ButtonLink>
        </Stack>
      </Flex>
    </SiteDrawer>
  );
}

function HeaderOverflowBar({
  containerRef,
  desktopRowProps,
  measureRef,
  overflows,
  compactRow,
}: {
  compactRow: ReactElement;
  containerRef: RefObject<HTMLDivElement | null>;
  desktopRowProps: HeaderDesktopRowProps;
  measureRef: RefObject<HTMLDivElement | null>;
  overflows: boolean;
}): ReactElement {
  return (
    <Box pos="relative" ref={containerRef}>
      <Box aria-hidden ref={measureRef} style={MEASURE_STYLE}>
        <HeaderDesktopRow {...desktopRowProps} fill={false} />
      </Box>
      {overflows ? null : (
        <Box visibleFrom="sm">
          <HeaderDesktopRow {...desktopRowProps} />
        </Box>
      )}
      <Box hiddenFrom={overflows ? undefined : "sm"}>{compactRow}</Box>
    </Box>
  );
}

export function HeaderClient({
  featuresHref,
  initialStars,
  pricingHref,
  webappUrl,
}: HeaderClientProps): ReactElement {
  const tHeader = useWebsiteLandingTranslations("Header");
  const [drawerOpened, { toggle: toggleDrawer, close: closeDrawer }] = useDisclosure(false);
  const [overflows, setOverflows] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);
  const loginHref = hrefAssert(`${webappUrl}/login`);
  const loginLabel = tHeader("LoginOrSignUp");
  const navLinks: HeaderNavLink[] = [
    { href: featuresHref, label: tHeader("Nav.Features") },
    { href: pricingHref, label: tHeader("Nav.Pricing") },
    { href: WEBSITE_ROUTES.BLOG, label: tHeader("Nav.Blog") },
    { href: routeAssert(WEBSITE_ROUTES.DOCS), label: tHeader("Nav.Docs") },
  ];
  const desktopRowProps: HeaderDesktopRowProps = {
    fill: true,
    loginHref,
    loginLabel,
    navAriaLabel: tHeader("Aria.PrimaryNavigation"),
    navLinks,
    stars: initialStars,
  };

  useLayoutEffect(() => {
    const container = containerRef.current;
    const measure = measureRef.current;
    if (!container || !measure) {
      return;
    }

    const update = () => {
      setOverflows(measure.scrollWidth > container.clientWidth);
    };

    const observer = new ResizeObserver(update);
    observer.observe(container);
    observer.observe(measure);
    update();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!overflows) {
      closeDrawer();
    }
  }, [closeDrawer, overflows]);

  const drawerHiddenFrom = overflows ? undefined : "sm";

  return (
    <Box className="sticky top-6 z-50" component="header">
      <Paper
        {...siteFrameProps}
        px="xs"
        py="md"
        radius={9999}
        shadow="md"
        style={{ overflow: "hidden" }}
      >
        <HeaderOverflowBar
          compactRow={
            <HeaderCompactRow
              closeLabel={tHeader("Aria.CloseNavigationMenu")}
              drawerOpened={drawerOpened}
              onToggle={toggleDrawer}
              openLabel={tHeader("Aria.OpenNavigationMenu")}
            />
          }
          containerRef={containerRef}
          desktopRowProps={desktopRowProps}
          measureRef={measureRef}
          overflows={overflows}
        />
      </Paper>

      <HeaderDrawer
        closeDrawer={closeDrawer}
        closeMenuLabel={tHeader("Aria.CloseMenu")}
        drawerOpened={drawerOpened}
        hiddenFrom={drawerHiddenFrom}
        loginHref={loginHref}
        loginLabel={loginLabel}
        navAriaLabel={tHeader("Aria.MobileNavigation")}
        navigationTitle={tHeader("NavigationTitle")}
        navLinks={navLinks}
        stars={initialStars}
      />
    </Box>
  );
}
