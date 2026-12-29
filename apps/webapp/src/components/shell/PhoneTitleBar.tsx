import { cn } from "cn";
import type { ReactNode } from "react";
import classes from "./PhoneTitleBar.module.css";

interface PhoneTitleBarProps {
  children: ReactNode;
  className?: string;
}

/**
 * First row of a page header. A phone shows it on the shell top bar in place of the logo.
 * `data-phone-title` is the marker that hides the logo, see `AppShellWrapper.module.css`.
 */
export function PhoneTitleBar({ children, className }: PhoneTitleBarProps) {
  return (
    <div className={cn(classes["bar"], className)} data-phone-title>
      {children}
    </div>
  );
}
