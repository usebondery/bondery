import { Image, Text } from "@mantine/core";
import { IconChevronRight } from "@tabler/icons-react";
import type { KeyboardEvent, PointerEvent, RefObject } from "react";
import type { TrayPopupView, TrayRow } from "../../lib/ipc";
import classes from "./TrayPopup.module.css";
import { ACTION_ICONS, BADGE_IMAGES } from "./trayArt";
import { HEADER_KEY, menuItems, useMenuFocus } from "./useMenuFocus";

interface PopupMenuProps {
  /** `false` draws the header as plain text, for when there is nothing to open. */
  headerOpens: boolean;
  menuRef: RefObject<HTMLDivElement | null>;
  onAction: (id: string) => void;
  onClose: () => void;
  view: TrayPopupView;
}

function PopupMenu({ headerOpens, menuRef, onAction, onClose, view }: PopupMenuProps) {
  const { onItemFocus, open } = useMenuFocus(menuRef);

  return (
    <div
      aria-label={view.label}
      className={classes["surface"]}
      data-open={open}
      onFocus={(event) => onItemFocus(event.target)}
      onKeyDown={(event) => onMenuKey(event, onClose)}
      onPointerLeave={() => menuRef.current?.focus()}
      ref={menuRef}
      role="menu"
      tabIndex={-1}
    >
      <Header onAction={onAction} opens={headerOpens} view={view} />
      {keyedRows(view.rows).map(({ key, row }) =>
        row.kind === "separator" ? (
          <hr className={classes["divider"]} key={key} />
        ) : (
          <ActionRow key={key} onAction={onAction} row={row} rowKey={key} />
        ),
      )}
    </div>
  );
}

/** The status image and line. It opens the main window. */
function Header({
  onAction,
  opens,
  view,
}: {
  onAction: (id: string) => void;
  opens: boolean;
  view: TrayPopupView;
}) {
  const content = (
    <>
      <Image alt="" className={classes["image"]} h={32} src={BADGE_IMAGES[view.badge]} w={32} />
      <span className={classes["headerText"]}>
        <Text component="span" fw={600} size="sm">
          {view.title}
        </Text>
        {view.line === null ? null : (
          <Text c="dimmed" component="span" lineClamp={2} size="xs">
            {view.line}
          </Text>
        )}
      </span>
    </>
  );

  if (!opens) {
    return (
      <div className={classes["header"]} role="presentation">
        {content}
      </div>
    );
  }
  return (
    <button
      className={classes["header"]}
      data-key={HEADER_KEY}
      data-label={view.title}
      onClick={() => onAction("open")}
      onPointerMove={focusUnderPointer}
      role="menuitem"
      tabIndex={-1}
      type="button"
    >
      {content}
      <IconChevronRight aria-hidden={true} className={classes["chevron"]} size={16} />
    </button>
  );
}

/** A row with an empty id only informs. It takes focus, so it can be read, but does not act. */
function ActionRow({
  onAction,
  row,
  rowKey,
}: {
  onAction: (id: string) => void;
  row: Extract<TrayRow, { kind: "action" }>;
  rowKey: string;
}) {
  const Icon = ACTION_ICONS[row.id];
  const acts = row.enabled && row.id !== "";
  return (
    <button
      aria-disabled={acts ? undefined : true}
      className={classes["row"]}
      data-key={rowKey}
      data-label={row.label}
      data-primary={row.primary || undefined}
      onClick={() => {
        if (acts) {
          onAction(row.id);
        }
      }}
      onPointerMove={focusUnderPointer}
      role="menuitem"
      tabIndex={-1}
      type="button"
    >
      <span aria-hidden={true} className={classes["icon"]}>
        {Icon ? <Icon size={18} stroke={1.75} /> : null}
      </span>
      <span className={classes["label"]}>{row.label}</span>
    </button>
  );
}

function focusUnderPointer(event: PointerEvent<HTMLButtonElement>) {
  if (document.activeElement !== event.currentTarget) {
    event.currentTarget.focus({ preventScroll: true });
  }
}

/** A key per row that follows the action across updates, not the position. */
function keyedRows(rows: TrayRow[]): { key: string; row: TrayRow }[] {
  const seen = new Map<string, number>();
  return rows.map((row) => {
    const name = row.kind === "separator" ? "separator" : row.id || "info";
    const count = seen.get(name) ?? 0;
    seen.set(name, count + 1);
    return { key: count === 0 ? name : `${name}-${count}`, row };
  });
}

/** Menu keys. Enter and Space need nothing here: a focused button handles them. */
function onMenuKey(event: KeyboardEvent<HTMLDivElement>, onClose: () => void) {
  if (event.ctrlKey || event.altKey || event.metaKey) {
    return;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    onClose();
    return;
  }
  const items = menuItems(event.currentTarget);
  const current = items.indexOf(document.activeElement as HTMLElement);
  const next = nextItem(event.key, items, current);
  if (next !== undefined || event.key === "Tab") {
    event.preventDefault();
    next?.focus();
  }
}

function nextItem(key: string, items: HTMLElement[], current: number): HTMLElement | undefined {
  if (key === "ArrowDown") {
    return items[(current + 1) % items.length];
  }
  if (key === "ArrowUp") {
    return items.at(current <= 0 ? -1 : current - 1);
  }
  if (key === "Home") {
    return items[0];
  }
  if (key === "End") {
    return items.at(-1);
  }
  if (key.length !== 1 || key === " ") {
    return;
  }
  const letter = key.toLocaleLowerCase();
  const after = [...items.slice(current + 1), ...items.slice(0, current + 1)];
  return after.find((item) => item.dataset["label"]?.toLocaleLowerCase().startsWith(letter));
}

export { PopupMenu };
