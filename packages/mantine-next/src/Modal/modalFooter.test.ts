import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, describe, it } from "node:test";
import { MantineProvider } from "@mantine/core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ModalFooter, type ModalFooterProps } from "#Modal/ModalFooter.js";
import { bonderyTheme } from "#theme.js";

const noop = () => undefined;

/** `useMediaQuery` reads `window.matchMedia` during the first render. */
function setViewport(isPhone: boolean) {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { matchMedia: () => ({ matches: isPhone }) },
  });
}

/** Visible labels in DOM order, which is also the focus order. */
function renderLabels(props: ModalFooterProps): string[] {
  const html = renderToStaticMarkup(
    createElement(MantineProvider, null, createElement(ModalFooter, props)),
  );
  return ["More", "Save", "Cancel", "Back", "Delete"]
    .filter((label) => html.includes(`>${label}<`))
    .toSorted((a, b) => html.indexOf(`>${a}<`) - html.indexOf(`>${b}<`));
}

describe("modal footer action order", () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, "window");
  });

  const edit = {
    actionLabel: "Save",
    cancelLabel: "Cancel",
    dangerLabel: "Delete",
    onCancel: noop,
    onDanger: noop,
  };
  const create = {
    actionLabel: "Save",
    cancelLabel: "Cancel",
    createMoreLabel: "More",
    onCancel: noop,
    onCreateMoreChange: noop,
  };

  it("puts the primary action first on a phone and the danger action last", () => {
    setViewport(true);
    assert.deepEqual(renderLabels(edit), ["Save", "Cancel", "Delete"]);
    assert.deepEqual(renderLabels(create), ["More", "Save", "Cancel"]);
  });

  it("puts the primary action last on desktop", () => {
    setViewport(false);
    assert.deepEqual(renderLabels(edit), ["Delete", "Cancel", "Save"]);
    assert.deepEqual(renderLabels(create), ["More", "Cancel", "Save"]);
  });
});

describe("create more without Cancel", () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, "window");
  });

  const props = { actionLabel: "Save", createMoreLabel: "More", onCreateMoreChange: noop };

  it("shows the switch before the primary action on a phone and on desktop", () => {
    for (const isPhone of [true, false]) {
      setViewport(isPhone);
      assert.deepEqual(renderLabels(props), ["More", "Save"]);
    }
  });
});

describe("phone sheet", () => {
  it("styles every class name that the Modal theme sets", () => {
    const css = readFileSync(new URL("./modalSheet.css", import.meta.url), "utf8");
    const classNames = Object.values(bonderyTheme.components?.["Modal"]?.classNames ?? {});
    assert.ok(classNames.length > 0);
    for (const className of classNames) {
      assert.ok(css.includes(`.${String(className)}`), String(className));
    }
  });
});
