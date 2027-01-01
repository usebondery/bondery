"use client";

import { Loader, Text, Title } from "@mantine/core";
import type { ReactNode } from "react";
import { ConnectArt, type ConnectArtState } from "@/components/auth/ConnectArt";
import type { ConnectApp } from "@/lib/auth/oauth-client-app";
import classes from "./AssistantSetup.module.css";

interface AssistantPaneLayoutProps {
  app: ConnectApp | undefined;
  artState: ConnectArtState;
  children?: ReactNode;
  description?: string;
  footer: ReactNode;
  isLoading?: boolean;
  title: string;
}

/**
 * The picture, the title, the content and the actions of each screen of the pane. The title can
 * take the focus, because the button that led here is gone.
 */
export function AssistantPaneLayout({
  app,
  artState,
  children,
  description,
  footer,
  isLoading = false,
  title,
}: AssistantPaneLayoutProps) {
  const isMessage = description !== undefined;

  return (
    <>
      <div className={classes["art"]}>
        <ConnectArt app={app} state={artState} />
      </div>
      {isLoading ? <Loader mx="auto" size="sm" /> : null}
      <div>
        <Title
          className={classes["heading"]}
          data-pane-heading
          order={3}
          size="h4"
          ta={isMessage ? "center" : undefined}
          tabIndex={-1}
        >
          {title}
        </Title>
        {isMessage ? (
          <Text c="dimmed" mt={4} size="sm" ta="center">
            {description}
          </Text>
        ) : null}
      </div>
      {children}
      {footer}
    </>
  );
}
