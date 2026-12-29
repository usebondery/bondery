"use client";

import { type ClipboardCopyState, CopyFailureAlert, useClipboardCopy } from "@bondery/mantine-next";
import docs from "@bondery/translations/locales/en/platform/website/WebsiteDocs.json" with {
  type: "json",
};
import { ActionIcon, Tooltip } from "@mantine/core";
import { IconCheck, IconLink, IconX } from "@tabler/icons-react";

const COPIED_MS = 1500;
const ICON_SIZE = 14;

type DocsHeadingLinkProps = {
  id: string;
};

const FEEDBACK = {
  copied: {
    ariaLabel: docs.Copy.HeadingCopied,
    color: "dimmed",
    icon: <IconCheck size={ICON_SIZE} />,
    tooltip: docs.Copy.HeadingCopied,
  },
  failed: {
    ariaLabel: docs.Copy.FailedTitle,
    color: "red",
    icon: <IconX size={ICON_SIZE} />,
    tooltip: docs.Copy.FailedTitle,
  },
  idle: {
    ariaLabel: docs.Copy.HeadingCopyLinkAria,
    color: "dimmed",
    icon: <IconLink size={ICON_SIZE} />,
    tooltip: docs.Copy.HeadingCopyLink,
  },
} as const satisfies Record<ClipboardCopyState, object>;

/** Hash link for a section. Visible on hover. The tooltip reports the copy, or that it failed. */
export function DocsHeadingLink({ id }: DocsHeadingLinkProps) {
  const { copy, state } = useClipboardCopy({
    copiedDuration: COPIED_MS,
    value: () => `${location.origin}${location.pathname}#${id}`,
  });
  const feedback = FEEDBACK[state];

  return (
    <>
      <Tooltip label={feedback.tooltip} opened={state === "idle" ? undefined : true}>
        <ActionIcon
          aria-label={feedback.ariaLabel}
          c={feedback.color}
          className="docsHeadingAnchor"
          color="gray"
          component="a"
          href={`#${id}`}
          onClick={copy}
          size="sm"
          variant="subtle"
        >
          {feedback.icon}
        </ActionIcon>
      </Tooltip>
      <CopyFailureAlert label={docs.Copy.FailedTitle} state={state} />
    </>
  );
}
