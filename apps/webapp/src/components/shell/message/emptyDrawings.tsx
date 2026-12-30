import { cn } from "cn";
import type { ReactElement } from "react";
import { Bust } from "./Bust";
import classes from "./emptyDrawings.module.css";
import shared from "./MessageArt.module.css";
import { INK, LIGHT, TINT } from "./paint";

type EmptyArtName =
  | "duplicates"
  | "graph"
  | "groups"
  | "hidden"
  | "interactions"
  | "keepInTouch"
  | "members"
  | "people"
  | "tags";

const inkGap = cn(shared["inkDots"], shared["gap"]);
const lateInkGap = cn(shared["inkDots"], shared["lateGap"]);

/** A tag that hangs from its hole at 48, 35. */
const TAG_SHAPE =
  "M41 15.5l-18 15a14 14 0 0 0-5 10.7V76a13 13 0 0 0 13 13h34a13 13 0 0 0 13-13V41.2a14 14 0 0 0-5-10.7l-18-15a11 11 0 0 0-14 0z";

/** Dots mark the place that waits for the first item. */
const EMPTY_DRAWINGS: Record<EmptyArtName, ReactElement> = {
  // The second card slides into the first one, and only its outline stays.
  duplicates: (
    <>
      <rect
        className={cn(shared["dots"], shared["lateGap"])}
        height="52"
        rx="15"
        width="56"
        x="33"
        y="10"
      />
      <rect
        className={classes["merging"]}
        fill={TINT}
        height="56"
        rx="17"
        width="60"
        x="31"
        y="8"
      />
      <rect fill={LIGHT} height="56" rx="17" width="60" x="7" y="32" />
      <Bust fill={INK} radius={8.5} top={42} x={37} />
    </>
  ),
  // The links come off, and the people stay apart.
  graph: (
    <>
      <path className={cn(shared["dots"], shared["gap"])} d="M34 34l30-10M32 48l28 24" />
      <path className={classes["cut"]} d="M34 34l30-10M32 48l28 24" />
      <g className={classes["apart"]} data-first>
        <circle cx="74" cy="21" fill={TINT} r="13" />
      </g>
      <g className={classes["apart"]} data-second>
        <circle cx="70" cy="77" fill={TINT} r="13" />
      </g>
      <circle cx="24" cy="41" fill={LIGHT} r="19" />
      <Bust fill={INK} radius={5.5} top={30} x={24} />
    </>
  ),
  // A folder opens, and nobody is in it.
  groups: (
    <>
      <path
        d="M9 27a13 13 0 0 1 13-13h14a10 10 0 0 1 8 4l3 4a6 6 0 0 0 5 2.5h22a13 13 0 0 1 13 13V66H9z"
        fill={TINT}
      />
      <g className={classes["folder"]}>
        <rect fill={LIGHT} height="50" rx="14" width="84" x="6" y="35" />
        <circle className={inkGap} cx="26" cy="60" r="7.5" />
        <circle className={inkGap} cx="48" cy="60" r="7.5" />
        <circle className={inkGap} cx="70" cy="60" r="7.5" />
      </g>
    </>
  ),
  // The eye blinks and sees nothing.
  hidden: (
    <g className={classes["eye"]}>
      <path
        d="M5.5 51.5c-1.3-2.2-1.3-4.8 0-7C14 30 29 20 48 20s34 10 42.5 24.5c1.3 2.2 1.3 4.8 0 7C82 66 67 76 48 76S14 66 5.5 51.5z"
        fill={LIGHT}
      />
      <circle className={inkGap} cx="48" cy="48" r="14.5" />
      <circle className={classes["iris"]} cx="48" cy="48" fill={INK} r="16" />
    </g>
  ),
  // The page of the calendar comes off, and the day is empty.
  interactions: (
    <>
      <rect fill={LIGHT} height="68" rx="18" width="74" x="11" y="18" />
      <path d="M11 40v-4a18 18 0 0 1 18-18h38a18 18 0 0 1 18 18v4z" fill={TINT} />
      <circle className={inkGap} cx="48" cy="62" r="12.5" />
      <g className={classes["sheet"]}>
        <path d="M11 40h74v28a18 18 0 0 1-18 18H29a18 18 0 0 1-18-18z" fill={LIGHT} />
        <path
          d="M48 73.5c-7-4.3-11.5-8.6-11.5-14a6.3 6.3 0 0 1 11.5-3.6 6.3 6.3 0 0 1 11.5 3.6c0 5.4-4.5 9.7-11.5 14z"
          fill={INK}
        />
      </g>
      <path className={classes["pins"]} d="M32 11v14M64 11v14" />
    </>
  ),
  // The hands turn once, and nobody is due.
  keepInTouch: (
    <>
      <circle cx="42" cy="42" fill={LIGHT} r="35" />
      <path className={classes["minuteHand"]} d="M42 42V21" />
      <path className={classes["hourHand"]} d="M42 42l12 8" />
      <circle cx="42" cy="42" fill={INK} r="5" />
      <circle cx="72" cy="72" fill={TINT} r="20" />
      <path
        className={lateInkGap}
        d="M72 83c-7-4.3-10.5-8-10.5-13a5.8 5.8 0 0 1 10.5-3.4 5.8 5.8 0 0 1 10.5 3.4c0 5-3.5 8.7-10.5 13z"
      />
    </>
  ),
  // Three places appear one after the other, and a plus invites the first person.
  members: (
    <>
      <g className={classes["place"]}>
        <Bust className={shared["dots"]} radius={7.5} top={22} x={14} />
      </g>
      <g className={classes["place"]} data-third>
        <Bust className={shared["dots"]} radius={7.5} top={22} x={82} />
      </g>
      <g className={classes["place"]} data-second>
        <Bust className={shared["dots"]} radius={10.5} top={14} x={48} />
      </g>
      <g className={classes["plus"]}>
        <circle cx="48" cy="78" fill={LIGHT} r="15" />
        <path d="M48 71.5v13M41.5 78h13" />
      </g>
    </>
  ),
  // An address book without a person on it.
  people: (
    <g className={classes["book"]}>
      <rect fill={TINT} height="80" rx="16" width="66" x="18" y="8" />
      <path d="M34 8h34a16 16 0 0 1 16 16v48a16 16 0 0 1-16 16H34z" fill={LIGHT} />
      <path className={classes["rings"]} d="M12 30h12M12 48h12M12 66h12" />
      <g className={shared["lateGap"]}>
        <Bust className={shared["inkDots"]} radius={9.5} top={27} x={59} />
      </g>
    </g>
  ),
  // Two tags swing on one hook, and the front one has no name.
  tags: (
    <>
      <path className={classes["backTag"]} d={TAG_SHAPE} fill={TINT} />
      <g className={classes["frontTag"]}>
        <path d={TAG_SHAPE} fill={LIGHT} />
        <circle cx="48" cy="35" fill={INK} r="6" />
        <path className={lateInkGap} d="M33 59h30M33 72h17" />
      </g>
    </>
  ),
};

export { EMPTY_DRAWINGS, type EmptyArtName };
