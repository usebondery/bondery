"use client";

import { SidebarNavItem, type SidebarNavItemProps } from "@bondery/mantine-next/SidebarNavItem";
import type { Route } from "next";
import Link from "next/link";

type NavLinkItemBaseProps = Pick<
  SidebarNavItemProps,
  "active" | "bordered" | "collapsed" | "dimLabel" | "icon" | "label" | "rightSection"
> & {
  showIndicator?: boolean;
};

export type NavLinkItemProps = NavLinkItemBaseProps &
  ({ href: Route; onClick?: undefined } | { href?: undefined; onClick: () => void });

/** Tailwind gap between sidebar nav rows. */
export const SIDEBAR_NAV_STACK_CLASSNAME = "gap-2!";

/** The shared sidebar row, with `next/link` as its link element. */
export function NavLinkItem({ href, onClick, showIndicator, ...props }: NavLinkItemProps) {
  if (href === undefined) {
    return <SidebarNavItem {...props} indicator={showIndicator ? {} : null} onClick={onClick} />;
  }

  return (
    <SidebarNavItem
      {...props}
      indicator={showIndicator ? {} : null}
      renderLink={(linkProps) => <Link href={href} {...linkProps} />}
    />
  );
}
