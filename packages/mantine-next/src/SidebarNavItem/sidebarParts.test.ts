import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { createTheme, MantineProvider, Tooltip } from "@mantine/core";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SettingsRow } from "#SettingsRow/SettingsRow.js";
import { SettingsSection } from "#SettingsSection/SettingsSection.js";
import { SidebarNavItem, type SidebarNavItemProps } from "#SidebarNavItem/SidebarNavItem.js";
import { SidebarUserCard } from "#SidebarUserCard/SidebarUserCard.js";

// A static render cannot hover, so tooltips are drawn open and in place.
const theme = createTheme({
  components: { Tooltip: Tooltip.extend({ defaultProps: { opened: true, withinPortal: false } }) },
});

const STYLE_TAGS = /<style[\s\S]*?<\/style>/gu;
const LINK_TO_SYNC = /<a [^>]*href="#sync"/u;
const CURRENT_LINK = /<a [^>]*aria-current="page"/u;
const CURRENT_BUTTON = /<button[^>]*aria-current="page"/u;
const HIDDEN_STATE = /mantine-VisuallyHidden-root[^>]*>, (?:<!-- -->)?Action needed</u;
const FORBIDDEN_IMPORT =
  /from "(?:next(?:\/[^"]*)?|#index\.js|@bondery\/mantine-next|[^"]*HelpButton[^"]*)"/u;

function render(element: ReactElement): string {
  return renderToStaticMarkup(createElement(MantineProvider, { theme }, element)).replaceAll(
    STYLE_TAGS,
    "",
  );
}

function Icon() {
  return createElement("svg", { "data-icon": true });
}

const navItem = (props: Partial<SidebarNavItemProps>) =>
  render(createElement(SidebarNavItem, { icon: Icon, label: "Sync", ...props }));

const link = (props: Record<string, unknown>) => createElement("a", { ...props, href: "#sync" });

describe("sidebar nav item", () => {
  it("draws the element of the caller in the link form", () => {
    const html = navItem({ renderLink: link });

    assert.match(html, LINK_TO_SYNC);
    assert.ok(!html.includes("<button"));
    assert.ok(!html.includes("aria-current"));
    assert.ok(html.includes("mantine-focus-auto"));
  });

  it("is a button without renderLink", () => {
    const html = navItem({ onClick: () => undefined });

    assert.ok(html.includes("<button"));
    assert.ok(html.includes('type="button"'));
  });

  it("marks the active page in both forms", () => {
    assert.match(navItem({ active: true, renderLink: link }), CURRENT_LINK);
    assert.match(navItem({ active: true }), CURRENT_BUTTON);
  });

  it("puts the indicator label in the text for screen readers", () => {
    const html = navItem({ indicator: { label: "Action needed" }, renderLink: link });

    assert.match(html, HIDDEN_STATE);
    assert.ok(html.includes("mantine-Indicator-indicator"));
    assert.ok(!navItem({ renderLink: link }).includes("mantine-Indicator-indicator"));
  });

  it("shows a tooltip and keeps a name in the collapsed rail", () => {
    const html = navItem({
      collapsed: true,
      indicator: { label: "Action needed" },
      renderLink: link,
    });

    assert.ok(html.includes('role="tooltip"'));
    assert.ok(html.includes('aria-label="Sync, Action needed"'));
    assert.ok(!navItem({ renderLink: link }).includes('role="tooltip"'));
  });
});

describe("sidebar user card", () => {
  it("shows the name and the current page", () => {
    const html = render(
      createElement(SidebarUserCard, {
        active: true,
        ariaLabel: "Account, Ada",
        avatar: "A",
        name: "Ada",
        renderLink: link,
      }),
    );

    assert.match(html, CURRENT_LINK);
    assert.ok(html.includes('aria-label="Account, Ada"'));
  });
});

describe("settings section and row", () => {
  it("puts the help control in the header", () => {
    const sectionId = "data";
    const sectionProps = {
      children: null,
      help: createElement("button", { type: "button" }, "Help"),
      icon: null,
      id: sectionId,
      title: "Data",
    };
    const html = render(createElement(SettingsSection, sectionProps));

    assert.ok(html.includes('id="data"'));
    assert.ok(html.includes(">Help</button>"));
  });

  it("puts no margin between the title and the description", () => {
    const html = render(createElement(SettingsRow, { description: "About", title: "Server" }));

    assert.ok(html.includes("line-height:1.35"));
    assert.ok(!html.includes("margin-bottom"));
  });

  it("colours a destructive row red and omits the icon column without an icon", () => {
    const html = render(createElement(SettingsRow, { danger: true, title: "Delete" }));

    assert.ok(html.includes("color:var(--mantine-color-red-text)"));
    assert.ok(!html.includes("mantine-ThemeIcon-root"));
  });

  it("adds the stacking classes only when asked", () => {
    const props = { control: "go", icon: createElement(Icon), title: "Server" };
    const stacked = render(createElement(SettingsRow, { ...props, stackControl: true }));

    assert.ok(stacked.includes('class="settingsRowStack"'));
    assert.ok(stacked.includes("settingsRowStackControl"));
    assert.ok(!render(createElement(SettingsRow, props)).includes("settingsRowStack"));
  });
});

describe("shared shell parts", () => {
  it("import neither Next.js nor the package barrel", () => {
    const folders = ["SettingsRow", "SettingsSection", "SidebarNavItem", "SidebarUserCard"];
    for (const folder of folders) {
      const directory = new URL(`../${folder}/`, import.meta.url);
      for (const file of readdirSync(directory)) {
        if (file.includes(".test.")) {
          continue;
        }
        const source = readFileSync(new URL(file, directory), "utf8");
        assert.doesNotMatch(source, FORBIDDEN_IMPORT, `${folder}/${file}`);
      }
    }
  });
});
