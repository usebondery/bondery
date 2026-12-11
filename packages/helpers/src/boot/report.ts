/**
 * Terminal renderer for process boot.
 * Writes to stdout so boot text stays out of structured logs.
 * Does not set `process.exitCode`.
 */

import { writeSync as fsWriteSync } from "node:fs";
import { BRAND_PRIMARY_COLOR } from "@bondery/branding/colors";

const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"] as const;
const SPINNER_INTERVAL_MS = 80;
const CLEAR_LINE_WIDTH = 80;
const MS_PER_SECOND = 1000;
const STDOUT_FD = 1;

const RESET = "\x1b[0m";
const GREEN = "\x1b[32m";
const RED = "\x1b[31m";
const DIM = "\x1b[2m";
const HEX_RADIX = 16;
const HEX_CHANNEL_LENGTH = 2;
const BOX_PADDING_X = 2;
const BOX_PADDING_Y = 1;

/** Truecolor foreground escape for a `#rrggbb` value. */
function foregroundFromHex(hex: string): string {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((start) =>
    Number.parseInt(hex.slice(start, start + HEX_CHANNEL_LENGTH), HEX_RADIX),
  );
  return `\x1b[38;2;${red};${green};${blue}m`;
}

/** The Bondery primary color, the same one the apps use. */
const BRAND_DOT_COLOR = foregroundFromHex(BRAND_PRIMARY_COLOR);
const BOLD = "\x1b[1m";
const BRAND_DOT = "●";
const CHECK_MARK = "\u2713";
const CROSS_MARK = "\u2717";

type WriteSync = (fd: number, buffer: Uint8Array) => number;

type StepState = {
  name: string;
  startTime: number;
};

/** True when the environment forbids color: NO_COLOR is set, or FORCE_COLOR is 0. */
function isColorForbidden(): boolean {
  return process.env["NO_COLOR"] !== undefined || process.env["FORCE_COLOR"] === "0";
}

/**
 * True when stdout is a TTY, so a spinner can redraw one line.
 * A pipe (turbo, Docker, CI) cannot redraw a line, so it gets one line per step instead.
 */
function isDefaultAnimated(): boolean {
  return !isColorForbidden() && Boolean(process.stdout.isTTY);
}

/**
 * True when ANSI color is welcome. A task runner such as turbo pipes the output of its tasks
 * and sets FORCE_COLOR to say the terminal behind the pipe shows color, so that counts too.
 */
function isDefaultColored(): boolean {
  if (isColorForbidden()) {
    return false;
  }
  const forced = process.env["FORCE_COLOR"];
  return Boolean(process.stdout.isTTY) || (forced !== undefined && forced !== "");
}

function formatElapsed(ms: number): string {
  if (ms < MS_PER_SECOND) {
    return `${ms}ms`;
  }
  return `${(ms / MS_PER_SECOND).toFixed(1)}s`;
}

function paint(code: string, text: string, colored: boolean): string {
  if (!colored) {
    return text;
  }
  return `${code}${text}${RESET}`;
}

type DefaultWriterEnvironment = {
  fsWrite: WriteSync;
  platform: string;
  stdout: { isTTY?: boolean; write: (chunk: Uint8Array) => unknown };
};

/**
 * Build the default stdout writer.
 *
 * A raw `fs.writeSync` to fd 1 hands UTF-8 bytes to the Windows console, which decodes them
 * with the active OEM code page (437 or 850) and shows the spinner, check marks and box as
 * mojibake. `process.stdout` on a Windows console goes through libuv, which converts UTF-8 to
 * UTF-16 and writes it as Unicode, so use it there. Everywhere else keep the synchronous fd
 * write, which lands before the process exits.
 */
export function createDefaultWriter(environment: DefaultWriterEnvironment): WriteSync {
  const { fsWrite, platform, stdout } = environment;
  if (platform === "win32" && stdout.isTTY === true) {
    return (_fd, buffer) => {
      stdout.write(buffer);
      return buffer.length;
    };
  }
  return fsWrite;
}

export type BootReporterOptions = {
  /** When true: ANSI color. Default: the value of `interactive` when set, else a TTY or FORCE_COLOR, never with NO_COLOR or FORCE_COLOR=0. */
  color?: boolean;
  /** When true: a spinner redraws the current step. Default: TTY and not NO_COLOR and FORCE_COLOR is not "0". */
  interactive?: boolean;
  writeSync?: (fd: number, buffer: Uint8Array) => number;
  /** Epoch ms for the box "Ready in" line. Default: Date.now() at construction. */
  startedAt?: number;
};

export class BootReporter {
  #currentStep: StepState | null = null;
  #spinnerFrame = 0;
  #spinnerInterval: ReturnType<typeof setInterval> | null = null;
  readonly #interactive: boolean;
  readonly #color: boolean;
  readonly #writeSync: WriteSync;
  readonly #startedAt: number;

  constructor(options: BootReporterOptions = {}) {
    this.#interactive = options.interactive ?? isDefaultAnimated();
    this.#color = options.color ?? options.interactive ?? isDefaultColored();
    this.#writeSync =
      options.writeSync ??
      createDefaultWriter({
        fsWrite: fsWriteSync,
        platform: process.platform,
        stdout: process.stdout,
      });
    this.#startedAt = options.startedAt ?? Date.now();
  }

  /** Write the brand dot, a space, the title, and a newline. */
  header(title: string): void {
    const brandDot = paint(BRAND_DOT_COLOR, BRAND_DOT, this.#color);
    const brandTitle = paint(`${BOLD}${BRAND_DOT_COLOR}`, title, this.#color);
    this.#write(`${brandDot} ${brandTitle}\n`);
  }

  /** Write the start text and a newline. */
  startMessage(text: string): void {
    this.#write(`${text}\n`);
  }

  /** Write plain text and a newline. Use this for a warning before the summary. */
  line(text: string): void {
    this.#write(`${text}\n`);
  }

  /**
   * Show one current step.
   * A later call replaces that step and does not end it.
   */
  beginStep(name: string): void {
    this.#currentStep = { name, startTime: Date.now() };
    if (!this.#interactive) {
      return;
    }
    this.#spinnerInterval = setInterval(() => {
      this.#spinnerFrame = (this.#spinnerFrame + 1) % SPINNER_FRAMES.length;
      this.#renderCurrentStep();
    }, SPINNER_INTERVAL_MS);
    this.#renderCurrentStep();
  }

  /**
   * End the current step when `name` matches. No-op when a different step is current.
   * `doneName` replaces the name on the result line, for "Generating x" then "Generated x".
   */
  endStep(name: string, doneName: string = name): void {
    if (this.#currentStep === null || this.#currentStep.name !== name) {
      return;
    }
    const elapsed = Date.now() - this.#currentStep.startTime;
    const elapsedText = formatElapsed(elapsed);
    this.#clearCurrentStep();
    const mark = paint(GREEN, CHECK_MARK, this.#color);
    this.#write(`${mark} ${doneName} (${elapsedText})\n`);
    this.#currentStep = null;
    this.#stopSpinner();
  }

  /** Fail the current step when `name` matches. No-op when a different step is current. */
  failStep(name: string, error: Error): void {
    if (this.#currentStep === null || this.#currentStep.name !== name) {
      return;
    }
    this.#clearCurrentStep();
    const mark = paint(RED, CROSS_MARK, this.#color);
    this.#write(`${mark} ${name}: ${error.message}\n`);
    this.#currentStep = null;
    this.#stopSpinner();
  }

  /** Write the summary plus a ready line, in a box. */
  finish(lines: string[]): void {
    const totalElapsed = Date.now() - this.#startedAt;
    const summary = [...lines, `Ready in ${formatElapsed(totalElapsed)}`];
    this.#write(this.#drawBox(summary));
  }

  #write(text: string): void {
    const buffer = new TextEncoder().encode(text);
    this.#writeSync(STDOUT_FD, buffer);
  }

  #renderCurrentStep(): void {
    if (this.#currentStep === null) {
      return;
    }
    const frames: readonly string[] = SPINNER_FRAMES;
    const frame = frames[this.#spinnerFrame];
    if (frame === undefined) {
      return;
    }
    const spinner = paint(DIM, frame, this.#color);
    this.#write(`\r${spinner} ${this.#currentStep.name}`);
  }

  #clearCurrentStep(): void {
    if (this.#interactive) {
      this.#write(`\r${" ".repeat(CLEAR_LINE_WIDTH)}\r`);
    }
  }

  #stopSpinner(): void {
    if (this.#spinnerInterval !== null) {
      clearInterval(this.#spinnerInterval);
      this.#spinnerInterval = null;
    }
  }

  #drawBox(lines: string[]): string {
    const contentWidth = Math.max(...lines.map((line) => line.length));
    const innerWidth = contentWidth + BOX_PADDING_X * 2;
    const horizontal = "─".repeat(innerWidth);
    const edge = (text: string) => paint(BRAND_DOT_COLOR, text, this.#color);
    const side = edge("│");
    const sidePadding = " ".repeat(BOX_PADDING_X);
    const blankRow = `${side}${" ".repeat(innerWidth)}${side}\n`;
    const top = edge(`╭${horizontal}╮`);
    const bottom = edge(`╰${horizontal}╯`);

    let result = `${top}\n${blankRow.repeat(BOX_PADDING_Y)}`;
    for (const line of lines) {
      result += `${side}${sidePadding}${line.padEnd(contentWidth)}${sidePadding}${side}\n`;
    }
    result += `${blankRow.repeat(BOX_PADDING_Y)}${bottom}\n`;
    return result;
  }
}

/** Bound origin Next.js records after listen. Undefined before the server listens. */
export function readNextBoundOrigin(): string | undefined {
  // biome-ignore lint/suspicious/noUndeclaredEnvVars: Next.js sets the variable at server start and it is not a Bondery env var
  const origin = process.env["__NEXT_PRIVATE_ORIGIN"]?.trim();
  if (origin === undefined || origin === "") {
    return undefined;
  }
  return origin;
}

/**
 * Next.js process start epoch ms, when the CLI set it.
 * Undefined when absent or not a finite positive number.
 */
export function readNextProcessStartTime(): number | undefined {
  // biome-ignore lint/suspicious/noUndeclaredEnvVars: Next.js sets the variable at server start and it is not a Bondery env var
  const raw = process.env["NEXT_PRIVATE_START_TIME"]?.trim();
  if (raw === undefined || raw === "") {
    return undefined;
  }
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    return undefined;
  }
  return value;
}
