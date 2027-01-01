import { Group, Text, Tooltip, UnstyledButton } from "@mantine/core";
import { IconPlus, IconX } from "@tabler/icons-react";
import { cn } from "cn";
import type { Route } from "next";
import Link from "next/link";
import { nonEmpty } from "@/lib/shared/nonEmpty";

interface TagPillProps {
  className?: string;
  clearable?: boolean;
  color?: string | null;
  /** Makes the pill a link. */
  href?: Route;
  label: string;
  onClick?: () => void;
  onRemove?: () => void;
  preventInputBlur?: boolean;
  removeTooltipLabel?: string;
  showAddIcon?: boolean;
  size?: "xs" | "sm" | "md";
  tooltipLabel?: string;
}

export function TagPill({
  label,
  color,
  href,
  onClick,
  tooltipLabel,
  showAddIcon = false,
  preventInputBlur = false,
  className,
  clearable = false,
  onRemove,
  removeTooltipLabel,
  size = "xs",
}: TagPillProps) {
  const spacingBySize: Record<
    NonNullable<TagPillProps["size"]>,
    { px: number; py: number; font: string }
  > = {
    md: { font: "md", px: 14, py: 8 },
    sm: { font: "sm", px: 12, py: 6 },
    xs: { font: "xs", px: 10, py: 4 },
  };

  const resolved = spacingBySize[size];
  const contentStyle = {
    alignItems: "center",
    color: nonEmpty(color),
    display: "flex",
    gap: 6,
    maxWidth: "100%",
    minWidth: 0,
    padding: `${resolved.py}px ${resolved.px}px`,
  };
  const text = (
    <Text c="inherit" fw={500} size={resolved.font} truncate>
      {label}
    </Text>
  );
  const backgroundColor = color ? `${color}1a` : "var(--mantine-color-gray-0)";
  const borderColor = color ? `${color}66` : "var(--mantine-color-gray-4)";

  const renderContent = () => {
    if (href) {
      return (
        <Tooltip disabled={!tooltipLabel} label={tooltipLabel}>
          <UnstyledButton component={Link} href={href} style={contentStyle}>
            {text}
          </UnstyledButton>
        </Tooltip>
      );
    }
    if (onClick) {
      return (
        <Tooltip label={tooltipLabel}>
          <UnstyledButton
            onClick={onClick}
            onMouseDown={(event) => {
              if (preventInputBlur) {
                event.preventDefault();
              }
            }}
            style={contentStyle}
          >
            {text}
            {showAddIcon ? <IconPlus size={14} /> : null}
          </UnstyledButton>
        </Tooltip>
      );
    }
    return <span style={contentStyle}>{text}</span>;
  };

  return (
    <Group
      className={cn("button-scale-effect", className)}
      gap={0}
      style={{
        backgroundColor,
        border: `1px solid ${borderColor}`,
        borderRadius: 999,
        maxWidth: "100%",
        minWidth: 0,
        overflow: "hidden",
      }}
      wrap="nowrap"
    >
      {renderContent()}

      {clearable && onRemove ? (
        <Tooltip label={removeTooltipLabel}>
          <UnstyledButton
            aria-label={removeTooltipLabel}
            onClick={(event) => {
              event.stopPropagation();
              onRemove();
            }}
            onMouseDown={(event) => {
              if (preventInputBlur) {
                event.preventDefault();
              }
            }}
            style={{
              alignItems: "center",
              borderLeft: `1px solid ${borderColor}`,
              color: nonEmpty(color) ?? "var(--mantine-color-gray-7)",
              display: "flex",
              justifyContent: "center",
              padding: `${resolved.py}px ${Math.max(8, resolved.py + 4)}px`,
            }}
            title={removeTooltipLabel}
          >
            <IconX size={14} />
          </UnstyledButton>
        </Tooltip>
      ) : null}
    </Group>
  );
}
