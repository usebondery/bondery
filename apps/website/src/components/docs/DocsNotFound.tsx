"use client";

import { WEBSITE_ROUTES } from "@bondery/helpers";
import { SearchTrigger } from "@bondery/mantine-next";
import docs from "@bondery/translations/locales/en/platform/website/WebsiteDocs.json" with {
  type: "json",
};
import { Box, NavLink, Stack, Text, Title } from "@mantine/core";
import { spotlight } from "@mantine/spotlight";
import { IconChevronRight, IconListCheck, IconRocket, IconServer } from "@tabler/icons-react";
import Link from "next/link";
import { UnansweredChat } from "@/components/not-found/UnansweredChat";
import { routeAssert } from "@/lib/navigation/route/assert";
import { DocsFrame } from "./DocsFrame";

const LINK_ICON_SIZE = 20;
const CHEVRON_SIZE = 16;
const SEARCH_HEIGHT = 44;

/** The icons match the ones in the sidebar. */
const STARTING_POINTS = [
  { icon: IconRocket, label: docs.NotFound.GettingStarted, path: "getting-started" },
  { icon: IconListCheck, label: docs.NotFound.HowToGuides, path: "bondery" },
  { icon: IconServer, label: docs.NotFound.SelfHosting, path: "deploy" },
] as const;

/** The 404 keeps the docs sidebar, so a stale link is one click from a real page. */
export function DocsNotFound() {
  return (
    <DocsFrame>
      {/* The column is as tall as the sidebar beside it, so the block sits in the middle of both. */}
      <Stack
        align="center"
        gap="xl"
        h={{ lg: "100%" }}
        justify="center"
        mih="60vh"
        pb={{ base: "xl", lg: 0 }}
      >
        <UnansweredChat greeting={docs.NotFound.Greeting} receipt={docs.NotFound.Read} />
        <Stack align="center" gap="xs">
          <Title order={1} size="h2" ta="center" textWrap="balance">
            {docs.NotFound.Title}
          </Title>
          <Text c="dimmed" style={{ textWrap: "balance" }} ta="center">
            {docs.NotFound.Description}
          </Text>
        </Stack>
        <Stack gap="xs" maw="26rem" w="100%">
          <SearchTrigger
            height={SEARCH_HEIGHT}
            label={docs.Sidebar.SearchLabel}
            onClick={() => spotlight.open()}
            shortcut={["mod", "k"]}
          />
          <Box aria-label={docs.NotFound.LinksAria} component="nav">
            {STARTING_POINTS.map(({ icon: PointIcon, label, path }) => (
              <NavLink
                component={Link}
                href={routeAssert(`${WEBSITE_ROUTES.DOCS}/${path}`)}
                key={path}
                label={label}
                leftSection={<PointIcon size={LINK_ICON_SIZE} />}
                rightSection={<IconChevronRight size={CHEVRON_SIZE} />}
                variant="subtle"
              />
            ))}
          </Box>
        </Stack>
      </Stack>
    </DocsFrame>
  );
}
