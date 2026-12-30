import { cn } from "cn";
import type { ReactElement } from "react";
import { Bust } from "./Bust";
import shared from "./MessageArt.module.css";
import classes from "./missingDrawings.module.css";
import { INK, LIGHT, TINT } from "./paint";

type MissingArtName = "chat" | "failed" | "group" | "page" | "person" | "settings";

const CLOUD_MASK_ID = "missing-cloud";
const LARGE_TEETH = [0, 45, 90, 135];
const SMALL_TEETH = [0, 60, 120];

/** White dots, or purple ones on a light shape, always mark what is gone. */
const MISSING_DRAWINGS: Record<MissingArtName, ReactElement> = {
  chat: (
    <>
      <path
        d="M27 13h42a18 18 0 0 1 18 18v20a18 18 0 0 1-18 18H46L31.5 81a3.5 3.5 0 0 1-5.8-2.7V69A18 18 0 0 1 9 51V31a18 18 0 0 1 18-18z"
        fill={LIGHT}
      />
      <circle className={cn(shared["inkDots"], shared["gap"])} cx="67" cy="41" r="6" />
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
      <g className={shared["gap"]}>
        <Bust className={shared["dots"]} radius={12} top={29} x={48} />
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
      <circle className={cn(shared["inkDots"], shared["gap"])} cx="33" cy="45" r="14.5" />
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
      <circle className={cn(shared["dots"], shared["lateGap"])} cx="73" cy="66" r="14" />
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

export { MISSING_DRAWINGS, type MissingArtName };
