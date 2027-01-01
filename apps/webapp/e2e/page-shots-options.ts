/** Options, names and the chat page of `page-shots.ts`. No browser here, so it has unit tests. */
import { parseArgs } from "node:util";

const SIZES: Record<string, { height: number; width: number }> = {
  desktop: { height: 900, width: 1280 },
  narrow: { height: 640, width: 320 },
  phone: { height: 844, width: 390 },
  tablet: { height: 1024, width: 820 },
};
const THEMES = ["light", "dark"] as const;
const DEVICES = ["android", "iphone"] as const;
const STEP_KINDS = ["click", "fill", "hover", "press", "type", "wait"] as const;
const CUSTOM_SIZE = /^(?<width>\d{3,4})x(?<height>\d{3,4})$/u;
/** Git Bash turns `/app/people` into `C:/Program Files/Git/app/people`. */
const GIT_BASH_PATH = /^[A-Za-z]:[\\/].*?[\\/]Git[\\/]/u;
const LEADING_SLASHES = /^\/+/u;
const NOT_SLUG = /[^a-z0-9]+/gu;
const EDGE_DASHES = /^-+|-+$/gu;
/** An Orca chat page shows at most 32 local images. */
const MAX_SHOTS = 32;
const PHONE_MAX_WIDTH = 767;

type Theme = (typeof THEMES)[number];
type Device = (typeof DEVICES)[number];

interface Step {
  kind: (typeof STEP_KINDS)[number];
  /** Accessible name, key or text. For `type`, the text to type in the focused field. */
  target: string;
  /** Text to type. Only for `fill`. */
  value?: string;
}

interface Shot {
  /** The phone that the browser says it is. Without one, it is a computer at every size. */
  device: Device | undefined;
  height: number;
  label: string;
  name: string;
  path: string;
  size: string;
  theme: Theme;
  width: number;
}

function list(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

/** `people` is `/app/people`. With `--signed-out`, `login` is `/login`. */
function resolvePath(input: string, isSignedOut: boolean): string {
  if (GIT_BASH_PATH.test(input)) {
    return `/${input.replace(GIT_BASH_PATH, "").replaceAll("\\", "/")}`;
  }
  if (input.startsWith("/")) {
    return input;
  }
  return isSignedOut ? `/${input}` : `/app/${input}`;
}

function parseStep(input: string): Step {
  const colon = input.indexOf(":");
  const kind = STEP_KINDS.find((item) => item === input.slice(0, colon));
  const rest = input.slice(colon + 1);
  if (!kind || !rest) {
    throw new Error(`--do "${input}" is not valid. Use ${STEP_KINDS.join(":, ")}: and a name.`);
  }
  if (kind !== "fill") {
    return { kind, target: rest };
  }
  const equals = rest.indexOf("=");
  if (equals < 1) {
    throw new Error(`--do "${input}" needs a value: fill:<label>=<text>`);
  }
  return { kind, target: rest.slice(0, equals), value: rest.slice(equals + 1) };
}

function parseSize(input: string): { height: number; width: number } {
  const known = SIZES[input];
  if (known) {
    return known;
  }
  const custom = CUSTOM_SIZE.exec(input)?.groups;
  if (!custom) {
    throw new Error(`--size ${input} is not one of ${Object.keys(SIZES).join(", ")} or 390x844`);
  }
  return { height: Number(custom["height"]), width: Number(custom["width"]) };
}

function slug(path: string): string {
  return path
    .replace(LEADING_SLASHES, "")
    .toLowerCase()
    .replace(NOT_SLUG, "-")
    .replace(EDGE_DASHES, "");
}

interface PageShotsOptions {
  /** Keeps notifications in the picture. Without it, a passing toast covers no content. */
  hasNotifications: boolean;
  isFull: boolean;
  isSignedOut: boolean;
  language: string | undefined;
  shots: Shot[];
  steps: Step[];
  title: string;
}

function parsePageShotsOptions(argv: string[]): PageShotsOptions {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    // `pnpm run shots -- people` passes the separator on.
    args: argv.filter((argument) => argument !== "--"),
    options: {
      device: { default: "", type: "string" },
      do: { default: [], multiple: true, type: "string" },
      full: { default: false, type: "boolean" },
      lang: { type: "string" },
      notifications: { default: false, type: "boolean" },
      "signed-out": { default: false, type: "boolean" },
      size: { default: "phone,desktop", type: "string" },
      theme: { default: "light", type: "string" },
      title: { type: "string" },
    },
  });
  if (positionals.length === 0) {
    throw new Error("Name at least one page, such as `pnpm run shots -- people`.");
  }

  const isSignedOut = values["signed-out"];
  if (isSignedOut && values.lang) {
    throw new Error("--lang is an account setting, so it does not work with --signed-out.");
  }
  const themes = list(values.theme).map((input) => {
    const theme = THEMES.find((item) => item === input);
    if (!theme) {
      throw new Error(`--theme ${input} is not one of ${THEMES.join(", ")}`);
    }
    return theme;
  });

  const devices = list(values.device).map((input) => {
    const device = DEVICES.find((item) => item === input);
    if (!device) {
      throw new Error(`--device ${input} is not one of ${DEVICES.join(", ")}`);
    }
    return device;
  });

  const shots = positionals.flatMap((input) => {
    const path = resolvePath(input, isSignedOut);
    return list(values.size).flatMap((size) =>
      themes.flatMap((theme) =>
        (devices.length > 0 ? devices : [undefined]).map((device) => {
          const { height, width } = parseSize(size);
          return {
            device,
            height,
            label: [path, size, device, theme === "dark" ? "dark" : undefined]
              .filter(Boolean)
              .join(" · "),
            name: [slug(path) || "root", size, device, theme].filter(Boolean).join("-"),
            path,
            size,
            theme,
            width,
          };
        }),
      ),
    );
  });
  if (shots.length > MAX_SHOTS) {
    throw new Error(`${shots.length} shots is too many for one chat page (at most ${MAX_SHOTS}).`);
  }

  return {
    hasNotifications: values.notifications,
    isFull: values.full,
    isSignedOut,
    language: values.lang,
    shots,
    steps: values.do.map(parseStep),
    title: values.title ?? [...new Set(shots.map((shot) => shot.path))].join(", "),
  };
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** One Orca chat page: phone shots side by side, wide shots below them. Orca loads the images. */
function buildChatPage(shots: { file: string; label: string; width: number }[]): string {
  const figures = (items: typeof shots) =>
    items
      .map(
        ({ file, label }) =>
          `<figure><figcaption>${escapeHtml(label)}</figcaption><img alt="${escapeHtml(label)}" src="${escapeHtml(file)}"></figure>`,
      )
      .join("\n");
  const phones = shots.filter((shot) => shot.width <= PHONE_MAX_WIDTH);
  const wide = shots.filter((shot) => shot.width > PHONE_MAX_WIDTH);

  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<style>
body { margin: 0; font: 14px var(--font-sans, system-ui); color: var(--foreground, #171717); background: var(--background, #fff); }
.shots { display: grid; gap: 24px 16px; align-items: start; }
.shots + .shots { margin-top: 24px; }
.phones { grid-template-columns: repeat(auto-fill, minmax(min(240px, 45%), 1fr)); }
.wide { grid-template-columns: repeat(auto-fill, minmax(min(440px, 100%), 1fr)); }
figure { margin: 0; }
figcaption { margin: 0 0 8px; color: var(--muted-foreground, #666); overflow-wrap: anywhere; }
img { display: block; width: 100%; border: 1px solid var(--border, #ddd); border-radius: var(--radius, 10px); }
.phones img { max-width: 390px; }
</style>
${phones.length > 0 ? `<div class="shots phones">\n${figures(phones)}\n</div>` : ""}
${wide.length > 0 ? `<div class="shots wide">\n${figures(wide)}\n</div>` : ""}
</html>
`;
}

export type { Device, PageShotsOptions, Shot, Step };
export { buildChatPage, parsePageShotsOptions, parseStep, resolvePath };
