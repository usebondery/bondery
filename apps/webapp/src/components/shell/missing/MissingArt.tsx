import { cn } from "cn";
import type { ReactElement } from "react";
import classes from "./MissingArt.module.css";

type MissingArtName = "chat" | "failed" | "group" | "page" | "person" | "settings";

const LIGHT = "url(#missing-light)";
const TINT = "url(#missing-tint)";
const INK = "url(#missing-ink)";
const CLOUD_MASK_ID = "missing-cloud";
const LARGE_TEETH = [0, 45, 90, 135];
const SMALL_TEETH = [0, 60, 120];
const GRADIENTS = [
  { end: classes["lightEnd"], id: "missing-light", start: classes["lightStart"] },
  { end: classes["tintEnd"], id: "missing-tint", start: classes["tintStart"] },
  { end: classes["inkEnd"], id: "missing-ink", start: classes["inkStart"] },
];

interface BustProps {
  className?: string;
  fill?: string;
  /** Radius of the head. The shoulders follow from it. */
  radius: number;
  top: number;
  x: number;
}

/** Head and shoulders. `x` is the middle and `top` is the top of the head. */
function Bust({ className, fill, radius, top, x }: BustProps): ReactElement {
  const left = x - radius * 1.75;
  const right = x + radius * 1.75;
  const neck = top + radius * 2.35;
  const curve = neck + radius * 0.5;
  const bottom = neck + radius * 1.75 - 3;

  return (
    <g className={className} fill={fill}>
      <circle cx={x} cy={top + radius} r={radius} />
      <path
        d={`M${left} ${bottom}C${left} ${curve} ${x - radius} ${neck} ${x} ${neck}S${right} ${curve} ${right} ${bottom}a3 3 0 0 1-3 3H${left + 3}a3 3 0 0 1-3-3z`}
      />
    </g>
  );
}

/** White dots, or purple ones on a light shape, always mark what is gone. */
const DRAWINGS: Record<MissingArtName, ReactElement> = {
  chat: (
    <>
      <path
        d="M27 13h42a18 18 0 0 1 18 18v20a18 18 0 0 1-18 18H46L31.5 81a3.5 3.5 0 0 1-5.8-2.7V69A18 18 0 0 1 9 51V31a18 18 0 0 1 18-18z"
        fill={LIGHT}
      />
      <circle className={cn(classes["inkDots"], classes["gap"])} cx="67" cy="41" r="6" />
      <circle className={classes["typing"]} cx="29" cy="41" fill={INK} r="6.5" />
      <circle className={classes["typing"]} cx="48" cy="41" data-second fill={INK} r="6.5" />
      <circle className={classes["fallenDot"]} cx="67" cy="41" fill={INK} r="8" />
    </>
  ),
  failed: (
    <>
      <mask height="96" id={CLOUD_MASK_ID} maskUnits="userSpaceOnUse" width="96" x="0" y="0">
        <rect fill="white" height="96" width="96" />
        <circle cx="70" cy="68" fill="black" r="23.5" />
      </mask>
      <g mask={`url(#${CLOUD_MASK_ID})`}>
        <circle cx="54" cy="37" fill={TINT} r="24" />
        <path
          d="M28 34a21 21 0 0 1 20 14.5c2-1 4.5-1.5 7-1.5h15a14.5 14.5 0 0 1 0 29H28a21 21 0 0 1 0-42z"
          fill={LIGHT}
        />
      </g>
      <circle cx="70" cy="68" fill={LIGHT} r="19" />
      <path className={classes["retry"]} d="M79 68a9 9 0 1 1-2.8-6.5M78.5 55.5v7h-7" />
    </>
  ),
  group: (
    <>
      <Bust fill={LIGHT} radius={9.5} top={25} x={20} />
      <Bust fill={LIGHT} radius={9.5} top={25} x={76} />
      <g className={classes["gap"]}>
        <Bust className={classes["dots"]} radius={12} top={29} x={48} />
      </g>
      <Bust className={classes["leaving"]} fill={TINT} radius={12} top={29} x={48} />
    </>
  ),
  page: (
    <g transform="rotate(-38 48 48)">
      <rect className={classes["link"]} height="28" rx="14" width="44" x="4" y="34" />
      <rect className={classes["link"]} data-second height="28" rx="14" width="44" x="48" y="34" />
      <path className={classes["spark"]} d="M48 26v-11M40 28l-6-8M56 28l6-8" />
    </g>
  ),
  person: (
    <>
      <rect fill={LIGHT} height="60" rx="18" width="84" x="6" y="16" />
      <rect fill={INK} height="8" rx="4" width="23" x="56" y="33" />
      <rect fill={TINT} height="8" rx="4" width="16" x="56" y="49" />
      <circle className={cn(classes["inkDots"], classes["gap"])} cx="33" cy="45" r="14.5" />
      <g className={classes["photo"]}>
        <circle cx="33" cy="45" fill={INK} r="16.5" />
        <Bust fill={LIGHT} radius={5} top={34.5} x={33} />
      </g>
    </>
  ),
  settings: (
    <>
      <g className={classes["largeGear"]} fill={LIGHT}>
        {LARGE_TEETH.map((turn) => (
          <rect
            height="64"
            key={turn}
            rx="5"
            transform={`rotate(${turn} 38 40)`}
            width="14"
            x="31"
            y="8"
          />
        ))}
        <circle cx="38" cy="40" r="25" />
        <circle cx="38" cy="40" fill={INK} r="10.5" />
      </g>
      <circle className={cn(classes["dots"], classes["lateGap"])} cx="73" cy="66" r="14" />
      <g className={classes["slip"]}>
        <g className={classes["smallGear"]} fill={TINT}>
          {SMALL_TEETH.map((turn) => (
            <rect
              height="36"
              key={turn}
              rx="3.5"
              transform={`rotate(${turn} 73 66)`}
              width="9"
              x="68.5"
              y="48"
            />
          ))}
          <circle cx="73" cy="66" r="13" />
          <circle cx="73" cy="66" fill={INK} r="5.5" />
        </g>
      </g>
    </>
  ),
};

/**
 * Decorative drawing for a page without content, in the style of the login drawings. The motion
 * plays once, after the drawing mounts. Change its `key` to play it again.
 */
function MissingArt({ name }: { name: MissingArtName }): ReactElement {
  return (
    <span className={classes["tile"]}>
      <svg aria-hidden="true" className={classes["drawing"]} fill="none" viewBox="0 0 96 96">
        <defs>
          {GRADIENTS.map(({ end, id, start }) => (
            <linearGradient id={id} key={id} x1="0" x2="0" y1="0" y2="1">
              <stop className={start} />
              <stop className={end} offset="1" />
            </linearGradient>
          ))}
        </defs>
        {DRAWINGS[name]}
      </svg>
    </span>
  );
}

export { MissingArt, type MissingArtName };
