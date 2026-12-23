"use client";

import { Button, type ButtonProps } from "@mantine/core";
import type { MouseEventHandler, ReactElement, ReactNode } from "react";
import Link, { type AppHref } from "#nextjs/nextLink.js";

export type ButtonLinkProps = Omit<ButtonProps, "component" | "href" | "children"> & {
  href: AppHref;
  children: ReactNode;
  target?: string;
  rel?: string;
  scroll?: boolean;
  className?: string;
  /** Runs before the link opens. */
  onClick?: MouseEventHandler<HTMLAnchorElement>;
};

/**
 * Renders a Mantine Button that uses Next.js Link for client-side navigation.
 *
 * @param props Button props with required href and children.
 * @returns A link-compatible Mantine Button component.
 */
export function ButtonLink({
  href,
  children,
  target,
  rel,
  scroll,
  className,
  onClick,
  ...buttonProps
}: ButtonLinkProps): ReactElement {
  return (
    <Button
      className={className}
      renderRoot={(props) => (
        <Link href={href} rel={rel} scroll={scroll} target={target} {...props} onClick={onClick} />
      )}
      {...buttonProps}
    >
      {children}
    </Button>
  );
}
