"use client";

import { Anchor, type AnchorProps, VisuallyHidden } from "@mantine/core";
import { IconExternalLink, IconWorld } from "@tabler/icons-react";
import { type ReactElement, type ReactNode, useState } from "react";
import { faviconUrlForHost, linkHostname } from "#ExternalLink/faviconUrl.js";

const FAVICON_SIZE = 16;

const failedFaviconHosts = new Set<string>();

function LinkFavicon({ host, src }: { host: string; src: string }) {
  const [failed, setFailed] = useState(() => failedFaviconHosts.has(host));

  if (failed) {
    return (
      <IconWorld
        aria-hidden
        size={FAVICON_SIZE}
        style={{ alignSelf: "center", display: "block", flexShrink: 0, margin: 0 }}
      />
    );
  }

  return (
    // biome-ignore lint/performance/noImgElement: 16px third-party favicon; not routed through the image optimizer.
    <img
      alt=""
      aria-hidden
      decoding="async"
      height={FAVICON_SIZE}
      loading="lazy"
      onError={() => {
        failedFaviconHosts.add(host);
        setFailed(true);
      }}
      src={src}
      style={{ alignSelf: "center", borderRadius: 2, display: "block", flexShrink: 0, margin: 0 }}
      width={FAVICON_SIZE}
    />
  );
}

export type ExternalLinkProps = Omit<AnchorProps, "children" | "href" | "rel" | "target"> & {
  children: ReactNode;
  /** Override the DuckDuckGo favicon for the host. */
  faviconSrc?: string;
  href: string;
  /**
   * Screen-reader hint after the label. Required so a caller cannot ship an untranslated
   * string. Pass the `common` catalog key `a11y.opensInNewTab` from the app's own translator.
   */
  newTabLabel: string;
  onClick?: () => void;
  /** @default true */
  showExternalIcon?: boolean;
  /** @default true */
  showFavicon?: boolean;
};

/**
 * Renders an `http(s)` link with the host favicon, an external-link marker, and a
 * screen-reader new-tab hint. A non-web href (`mailto:`, `tel:`, a path) falls back
 * to a plain anchor without the new-tab behavior.
 *
 * @param props Anchor props with a required href and children.
 * @returns A Mantine Anchor that opens the target in a new tab.
 */
export function ExternalLink({
  children,
  faviconSrc,
  href,
  newTabLabel,
  onClick,
  showExternalIcon = true,
  showFavicon = true,
  underline = "hover",
  ...anchorProps
}: ExternalLinkProps): ReactElement {
  const host = linkHostname(href);

  if (!host) {
    return (
      <Anchor href={href} onClick={onClick} underline={underline} {...anchorProps}>
        {children}
      </Anchor>
    );
  }

  return (
    <Anchor
      {...anchorProps}
      display="inline-flex"
      href={href}
      onClick={onClick}
      rel="noopener noreferrer"
      style={{ alignItems: "center", flexWrap: "nowrap", gap: 6, ...anchorProps.style }}
      target="_blank"
      underline={underline}
    >
      {showFavicon ? <LinkFavicon host={host} src={faviconSrc ?? faviconUrlForHost(host)} /> : null}
      <span>{children}</span>
      {showExternalIcon ? (
        <>
          <IconExternalLink
            aria-hidden
            size={14}
            style={{ alignSelf: "center", flexShrink: 0, margin: 0, opacity: 0.6 }}
          />
          <VisuallyHidden>{` ${newTabLabel}`}</VisuallyHidden>
        </>
      ) : null}
    </Anchor>
  );
}
