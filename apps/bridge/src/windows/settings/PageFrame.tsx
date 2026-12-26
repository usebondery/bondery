import { PageScrollArea } from "@bondery/mantine-next/PageScrollArea";
import { Group, Stack, Title } from "@mantine/core";
import type { ComponentType, ReactNode } from "react";
import { useFocusOnOpen } from "../useFocusOnOpen";
import classes from "./pages.module.css";

export interface PageFrameProps {
  children: ReactNode;
  icon: ComponentType<{ size?: number; stroke?: number }>;
  /** Names the page, not its translated title: a language change must not move focus. */
  pageId: string;
  title: string;
}

/** A settings page: its heading and a column of cards, in its own scroll area. */
export function PageFrame({ children, icon: Icon, pageId, title }: PageFrameProps) {
  const headingRef = useFocusOnOpen<HTMLHeadingElement>(pageId);

  return (
    <main className={classes["main"]}>
      <PageScrollArea>
        <div className={classes["column"]}>
          <Group gap="sm" mb="lg" wrap="nowrap">
            <Icon size={28} stroke={1.5} />
            <Title
              className={classes["heading"]}
              order={1}
              ref={headingRef}
              size="h2"
              tabIndex={-1}
            >
              {title}
            </Title>
          </Group>
          <Stack gap="xl">{children}</Stack>
        </div>
      </PageScrollArea>
    </main>
  );
}
