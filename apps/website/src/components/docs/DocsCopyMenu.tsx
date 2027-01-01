"use client";

import { detachPromise } from "@bondery/helpers/async";
import { fetchWithDeadline } from "@bondery/helpers/http/fetch-with-deadline";
import {
  DropdownOption,
  DropdownOptionMenu,
  errorNotificationTemplate,
  successNotificationTemplate,
  writeToClipboard,
} from "@bondery/mantine-next";
import docs from "@bondery/translations/locales/en/platform/website/WebsiteDocs.json" with {
  type: "json",
};
import { Button, Menu } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { IconBrandGithub, IconChevronDown, IconMarkdown } from "@tabler/icons-react";
import { useRef } from "react";

const MARKDOWN_TIMEOUT_MS = 15_000;

interface DocsCopyMenuProps {
  githubUrl: string;
  markdownUrl: string;
  pageUrl: string;
}

function openInNewTab(url: string) {
  window.open(url, "_blank", "noopener,noreferrer");
}

function DocsCopyMenu({ githubUrl, markdownUrl, pageUrl }: DocsCopyMenuProps) {
  const pendingRef = useRef<boolean>(false);

  async function copyMarkdownLink() {
    const url = new URL(markdownUrl, location.origin).href;
    try {
      await writeToClipboard(url);
      notifications.show(
        successNotificationTemplate({
          reason: "invisible",
          title: docs.Copy.LinkCopiedTitle,
        }),
      );
    } catch {
      notifications.show(
        errorNotificationTemplate({
          description: docs.Copy.FailedLinkDescription,
          title: docs.Copy.FailedTitle,
        }),
      );
    }
  }

  function beginCopy(): boolean {
    if (pendingRef.current) {
      return false;
    }

    pendingRef.current = true;
    return true;
  }

  async function copyMarkdown() {
    if (!beginCopy()) {
      return;
    }

    try {
      const response = await fetchWithDeadline(markdownUrl, undefined, {
        timeoutMs: MARKDOWN_TIMEOUT_MS,
      });
      if (!response.ok) {
        throw new Error("Copy failed");
      }

      const markdown = await response.text();
      await writeToClipboard(markdown);
      notifications.show(
        successNotificationTemplate({
          reason: "invisible",
          title: docs.Copy.MarkdownCopiedTitle,
        }),
      );
    } catch {
      notifications.show(
        errorNotificationTemplate({
          description: docs.Copy.FailedMarkdownDescription,
          title: docs.Copy.FailedTitle,
        }),
      );
    } finally {
      pendingRef.current = false;
    }
  }

  return (
    <Button.Group data-page-url={pageUrl}>
      <Button onClick={() => detachPromise(copyMarkdownLink())} type="button" variant="default">
        {docs.Copy.LinkLabel}
      </Button>
      <DropdownOptionMenu position="bottom-end" width={240} withinPortal>
        <Menu.Target>
          <Button aria-haspopup="menu" aria-label={docs.Copy.MoreActions} px="xs" variant="default">
            <IconChevronDown size={16} />
          </Button>
        </Menu.Target>
        <Menu.Dropdown miw={220}>
          <DropdownOption
            icon={<IconMarkdown size={16} />}
            label={docs.Copy.CopyMarkdown}
            onSelect={() => detachPromise(copyMarkdown())}
          />
          <DropdownOption
            external
            icon={<IconBrandGithub size={16} />}
            label={docs.Copy.OpenOnGitHub}
            onSelect={() => openInNewTab(githubUrl)}
          />
          <DropdownOption
            external
            icon={<IconMarkdown size={16} />}
            label={docs.Copy.ViewAsMarkdown}
            onSelect={() => openInNewTab(markdownUrl)}
          />
        </Menu.Dropdown>
      </DropdownOptionMenu>
    </Button.Group>
  );
}

export type { DocsCopyMenuProps };
export { DocsCopyMenu };
