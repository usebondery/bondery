/** The colors a tag can have with one tap. Each `name` is a key of `TagsSettings.ColorNames`. */
const TAG_COLORS = [
  { name: "Red", value: "#fa5252" },
  { name: "Pink", value: "#e64980" },
  { name: "Purple", value: "#be4bdb" },
  { name: "Violet", value: "#7950f2" },
  { name: "Indigo", value: "#4c6ef5" },
  { name: "Blue", value: "#228be6" },
  { name: "Cyan", value: "#15aabf" },
  { name: "Teal", value: "#12b886" },
  { name: "Green", value: "#40c057" },
  { name: "LightGreen", value: "#82c91e" },
  { name: "Yellow", value: "#fab005" },
  { name: "Orange", value: "#fd7e14" },
  { name: "Gray", value: "#868e96" },
] as const;

const PRESET_VALUES: ReadonlySet<string> = new Set(TAG_COLORS.map(({ value }) => value));

function isPresetColor(color: string): boolean {
  return PRESET_VALUES.has(color.toLowerCase());
}

/** The color for a new tag: the first one that the fewest tags have. */
function pickTagColor(usedColors: ReadonlyArray<string | null>): string {
  const uses = new Map<string, number>(TAG_COLORS.map(({ value }) => [value, 0]));
  for (const color of usedColors) {
    const key = color?.toLowerCase();
    const count = key === undefined ? undefined : uses.get(key);
    if (key !== undefined && count !== undefined) {
      uses.set(key, count + 1);
    }
  }
  const fewest = Math.min(...uses.values());
  return TAG_COLORS.find(({ value }) => uses.get(value) === fewest)?.value ?? TAG_COLORS[0].value;
}

const HEX_PATTERN = /^#?(?<digits>[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/iu;
const FUNCTION_PATTERN = /^(?<model>rgb|hsl)a?\((?<values>[^()]+)\)$/iu;
const SEPARATOR_PATTERN = /\s*[,/]\s*|\s+/u;
const NUMBER_PATTERN = /^-?(?:\d+\.?\d*|\.\d+)$/u;
const PERCENT_SIGN = /%$/u;
const DEGREES = /deg$/iu;
const SHORT_HEX_LENGTH = 4;
const HEX_LENGTH = 6;
const HEX_RADIX = 16;
const COLOR_CHANNELS = 3;
const MAX_CHANNEL = 255;
const PERCENT = 100;
const FULL_TURN = 360;
const HUE_STEP = 30;
const HUE_STEPS = 12;

function toHex(channels: number[]): string {
  const digits = channels.map((channel) =>
    Math.round(channel).toString(HEX_RADIX).padStart(2, "0"),
  );
  return `#${digits.join("")}`;
}

/** A number from zero to `max`, or null. */
function parseInRange(text: string, max: number): number | null {
  if (!NUMBER_PATTERN.test(text)) {
    return null;
  }
  const value = Number(text);
  return value >= 0 && value <= max ? value : null;
}

/** A share from 0 to 1. CSS also takes the number without the percent sign. */
function parseShare(text: string): number | null {
  const value = parseInRange(text.replace(PERCENT_SIGN, ""), PERCENT);
  return value === null ? null : value / PERCENT;
}

function parseRgb(values: string[]): string | null {
  const channels = values.map((text) => {
    if (!text.endsWith("%")) {
      return parseInRange(text, MAX_CHANNEL);
    }
    const share = parseShare(text);
    return share === null ? null : share * MAX_CHANNEL;
  });
  const valid = channels.filter((channel) => channel !== null);
  return valid.length === channels.length ? toHex(valid) : null;
}

function parseHsl([hueText = "", saturationText = "", lightnessText = ""]: string[]):
  | string
  | null {
  const hueNumber = hueText.replace(DEGREES, "");
  const saturation = parseShare(saturationText);
  const lightness = parseShare(lightnessText);
  if (!NUMBER_PATTERN.test(hueNumber) || saturation === null || lightness === null) {
    return null;
  }
  const hue = ((Number(hueNumber) % FULL_TURN) + FULL_TURN) % FULL_TURN;
  const chroma = saturation * Math.min(lightness, 1 - lightness);
  // The formula of the CSS Color specification. The offsets stand for red, green and blue.
  const channel = (offset: number) => {
    const step = (offset + hue / HUE_STEP) % HUE_STEPS;
    return lightness - chroma * Math.max(-1, Math.min(step - 3, 9 - step, 1));
  };
  return toHex([channel(0), channel(8), channel(4)].map((value) => value * MAX_CHANNEL));
}

/**
 * Turns a HEX, RGB or HSL code into `#rrggbb`, the only form the API stores. Null when the code is
 * not complete. A tag has a solid color, so the transparency of a code is left out.
 *
 * Mantine `isColorValid` does not accept codes with spaces, such as `rgb(138 109 59)`.
 */
function parseColorCode(code: string): string | null {
  const text = code.trim();
  const digits = HEX_PATTERN.exec(text)?.groups?.["digits"]?.toLowerCase();
  if (digits) {
    const long =
      digits.length <= SHORT_HEX_LENGTH
        ? Array.from(digits, (digit) => digit.repeat(2)).join("")
        : digits;
    return `#${long.slice(0, HEX_LENGTH)}`;
  }

  const groups = FUNCTION_PATTERN.exec(text)?.groups;
  const values = groups?.["values"]?.trim().split(SEPARATOR_PATTERN) ?? [];
  const [alpha, ...rest] = values.slice(COLOR_CHANNELS);
  const hasValidAlpha = alpha === undefined || parseShare(alpha) !== null;
  if (values.length < COLOR_CHANNELS || rest.length > 0 || !hasValidAlpha) {
    return null;
  }
  const channels = values.slice(0, COLOR_CHANNELS);
  return groups?.["model"]?.toLowerCase() === "hsl" ? parseHsl(channels) : parseRgb(channels);
}

export { isPresetColor, parseColorCode, pickTagColor, TAG_COLORS };
