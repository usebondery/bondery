"use client";

import { Loader, MenuDivider, MenuItem, Tooltip } from "@mantine/core";
import { Fragment, type ReactElement } from "react";
import type { PhoneAction } from "#PhoneActionBar/PhoneActionSheet.js";

function RowMenuItem({ action }: { action: ListRowAction }) {
  return (
    <Tooltip
      disabled={!(action.disabled && action.disabledTooltip)}
      label={action.disabledTooltip ?? ""}
    >
      {/* A disabled item sends no pointer events, so the tooltip needs an element around it. */}
      <div>
        <MenuItem
          color={action.color}
          disabled={action.disabled === true || action.loading === true}
          leftSection={action.loading ? <Loader size={16} /> : action.icon}
          onClick={action.onClick}
        >
          {action.label}
        </MenuItem>
      </div>
    </Tooltip>
  );
}

export interface ListRowAction
  extends Pick<
    PhoneAction,
    "color" | "disabled" | "disabledTooltip" | "icon" | "key" | "label" | "loading"
  > {
  onClick: () => void;
}

/** Content of a `Menu.Dropdown`. A line separates the groups. */
export function ActionMenuGroups({
  actionGroups,
}: {
  actionGroups: ListRowAction[][];
}): ReactElement {
  return (
    <>
      {actionGroups.map((actions, index) => (
        <Fragment key={actions.map((action) => action.key).join()}>
          {index > 0 ? <MenuDivider /> : null}
          {actions.map((action) => (
            <RowMenuItem action={action} key={action.key} />
          ))}
        </Fragment>
      ))}
    </>
  );
}
