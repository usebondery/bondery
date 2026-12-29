"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { PageWrapper } from "@/components/shell/PageWrapper";
import { routeSettings } from "@/lib/navigation/route/settings";
import classes from "./SettingsFrame.module.css";

const styles = {
  content: classes["content"] ?? "",
  frame: classes["frame"] ?? "",
  menu: classes["menu"] ?? "",
  menuContent: classes["menuContent"] ?? "",
};

/**
 * Settings menu and the open section. A phone shows one of them, by path: the menu on
 * `/app/settings`, the section on its own page. Desktop shows both side by side.
 */
export function SettingsFrame({ children, menu }: { children: ReactNode; menu: ReactNode }) {
  const isMenuPage = usePathname() === routeSettings();

  return (
    <PageWrapper>
      <div className={styles.frame} data-menu={isMenuPage || undefined}>
        <div className={styles.menu}>
          <div className={styles.menuContent}>{menu}</div>
        </div>
        <div className={styles.content}>{children}</div>
      </div>
    </PageWrapper>
  );
}
