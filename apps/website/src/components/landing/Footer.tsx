import { SOCIAL_LINKS, WEBSITE_ROUTES } from "@bondery/helpers";
import type { I18nLanguageCookieOptions } from "@bondery/helpers/locale";
import { AnchorLink, type AppHref, hrefAssert } from "@bondery/mantine-next";
import type { SupportedLocale } from "@bondery/schemas/locale";
import type { TranslateFn } from "@bondery/translations";
import { Box, Divider, Flex, Paper, Title } from "@mantine/core";
import {
  IconBrandDiscordFilled,
  IconBrandGithubFilled,
  IconBrandLinkedinFilled,
  IconBrandReddit,
  IconBrandX,
} from "@tabler/icons-react";
import { getLocalizedPath } from "next-i18next";
import type { ReactNode } from "react";
import { Logo } from "@/components/Logo";
import { siteFrameProps } from "@/components/site-shell";
import { routing } from "@/i18n.routing";
import { WEBSITE_URL } from "@/lib/config";
import { buildI18nCookieOptions } from "@/lib/i18n/cookie-options";
import { getWebsiteLandingTranslations } from "@/lib/i18n/generated/hooks.server";
import { resolveMarketingLocale } from "@/lib/i18n/resolveMarketingLocale.server";
import { routeAssert } from "@/lib/navigation/route/assert";
import { FooterLanguagePicker } from "./FooterLanguagePicker";
import { FooterThemePicker } from "./FooterThemePicker";
import { LANDING_SECTION_IDS } from "./sectionIds";

type LinkItem = {
  key: string;
  title: ReactNode;
  href?: AppHref;
  target?: string;
};

type LinkGroupItem = {
  title: string;
  links: LinkItem[];
};

function hasHref(link: LinkItem): link is LinkItem & { href: AppHref } {
  return typeof link.href === "string" && link.href.length > 0;
}

function LinkGroup({ title, links }: LinkGroupItem) {
  return (
    <Box>
      <Title fw="bold" mb="xs" order={3}>
        {title}
      </Title>
      {links.filter(hasHref).map((link) => (
        <AnchorLink
          c="dimmed"
          display="block"
          fz="sm"
          href={link.href}
          key={link.key}
          py={4}
          target={link.target}
        >
          {link.title}
        </AnchorLink>
      ))}
    </Box>
  );
}

/** Network names are brand names. They are not translated. */
const NETWORK_NAMES = {
  discord: "Discord",
  github: "GitHub",
  linkedin: "LinkedIn",
  reddit: "Reddit",
  x: "X",
} as const;

function SocialTitle({ icon: Icon, name }: { icon: typeof IconBrandX; name: string }) {
  return (
    <Flex align="center" gap={4}>
      <Icon size={16} /> {name}
    </Flex>
  );
}

type FooterTranslate = TranslateFn<"WebsiteLanding", "Footer">;

function FooterLinkColumns({
  contactHref,
  homeBase,
  tFooter,
}: {
  contactHref: AppHref;
  homeBase: string;
  tFooter: FooterTranslate;
}) {
  return (
    <Flex gap={{ base: "lg" }} mb="xl" px="md" wrap="wrap">
      <Box style={{ minWidth: "200px" }}>
        <LinkGroup
          links={[
            {
              href: hrefAssert(`${homeBase}#${LANDING_SECTION_IDS.features}`),
              key: "features",
              title: tFooter("Links.Features"),
            },
            {
              href: hrefAssert(`${homeBase}#${LANDING_SECTION_IDS.pricing}`),
              key: "pricing",
              title: tFooter("Links.Pricing"),
            },
            {
              href: routeAssert(WEBSITE_ROUTES.DOCS),
              key: "docs",
              title: tFooter("Links.Docs"),
            },
            {
              href: hrefAssert("/roadmap"),
              key: "roadmap",
              target: "_blank",
              title: tFooter("Links.Roadmap"),
            },
          ]}
          title={tFooter("Groups.Product")}
        />
      </Box>
      <Box style={{ minWidth: "200px" }}>
        <LinkGroup
          links={[
            { href: WEBSITE_ROUTES.BLOG, key: "blog", title: tFooter("Links.Blog") },
            {
              href: contactHref,
              key: "contact",
              title: tFooter("Links.Contact"),
            },
            {
              href: hrefAssert("/status"),
              key: "status",
              target: "_blank",
              title: tFooter("Links.Status"),
            },
          ]}
          title={tFooter("Groups.Company")}
        />
      </Box>
      <Box style={{ minWidth: "200px" }}>
        <LinkGroup
          links={[
            {
              href: WEBSITE_ROUTES.PRIVACY,
              key: "privacy",
              title: tFooter("Links.Privacy"),
            },
            { href: WEBSITE_ROUTES.TERMS, key: "terms", title: tFooter("Links.Terms") },
            {
              href: WEBSITE_ROUTES.SECURITY,
              key: "security",
              title: tFooter("Links.Security"),
            },
          ]}
          title={tFooter("Groups.Legal")}
        />
      </Box>
      <Box style={{ minWidth: "200px" }}>
        <LinkGroup
          links={[
            {
              href: SOCIAL_LINKS.discord,
              key: "discord",
              target: "_blank",
              title: <SocialTitle icon={IconBrandDiscordFilled} name={NETWORK_NAMES.discord} />,
            },
            {
              href: SOCIAL_LINKS.reddit,
              key: "reddit",
              target: "_blank",
              title: <SocialTitle icon={IconBrandReddit} name={NETWORK_NAMES.reddit} />,
            },
            {
              href: SOCIAL_LINKS.x,
              key: "x",
              target: "_blank",
              title: <SocialTitle icon={IconBrandX} name={NETWORK_NAMES.x} />,
            },
            {
              href: SOCIAL_LINKS.linkedin,
              key: "linkedin",
              target: "_blank",
              title: <SocialTitle icon={IconBrandLinkedinFilled} name={NETWORK_NAMES.linkedin} />,
            },
            {
              href: SOCIAL_LINKS.github,
              key: "github",
              target: "_blank",
              title: <SocialTitle icon={IconBrandGithubFilled} name={NETWORK_NAMES.github} />,
            },
          ]}
          title={tFooter("Groups.Connect")}
        />
      </Box>
    </Flex>
  );
}

const LANGUAGE_PICKER_MAX_WIDTH = 280;
const LANGUAGE_PICKER_MIN_WIDTH = 200;
const LANGUAGE_PICKER_FLEX = "1 1 12rem";

function FooterBrandBar({
  cookieOptions,
  lng,
}: {
  cookieOptions: I18nLanguageCookieOptions;
  lng: SupportedLocale;
}) {
  return (
    <Flex align="center" gap="md" justify="space-between" px="md" w="100%" wrap="wrap">
      <Logo iconSize={28} textSize="md" />
      <Flex
        align="center"
        gap="md"
        justify="flex-end"
        style={{ flex: LANGUAGE_PICKER_FLEX }}
        wrap="wrap"
      >
        <Box style={{ flexShrink: 0 }} w={{ base: "100%", xs: "auto" }}>
          <FooterThemePicker />
        </Box>
        <Box
          maw={LANGUAGE_PICKER_MAX_WIDTH}
          miw={LANGUAGE_PICKER_MIN_WIDTH}
          style={{ flex: LANGUAGE_PICKER_FLEX }}
        >
          <FooterLanguagePicker cookieOptions={cookieOptions} lng={lng} />
        </Box>
      </Flex>
    </Flex>
  );
}

export async function Footer() {
  const lng = await resolveMarketingLocale();
  const tFooter = await getWebsiteLandingTranslations("Footer");
  const homeBase = getLocalizedPath("/", lng, routing);
  const contactHref = routeAssert(getLocalizedPath("/contact", lng, routing));
  const cookieOptions = buildI18nCookieOptions(WEBSITE_URL);

  return (
    <Box component="footer" my="xl">
      <Paper
        {...siteFrameProps}
        p={{ base: "md", sm: "xl" }}
        radius="md"
        shadow="md"
        style={{
          backgroundColor: "light-dark(var(--mantine-color-gray-0), var(--mantine-color-dark-8))",
        }}
        withBorder
      >
        <FooterLinkColumns contactHref={contactHref} homeBase={homeBase} tFooter={tFooter} />
        <Divider my="xl" />
        <FooterBrandBar cookieOptions={cookieOptions} lng={lng} />
      </Paper>
    </Box>
  );
}
