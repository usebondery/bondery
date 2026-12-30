import type { ReactElement } from "react";
import { EMPTY_DRAWINGS, type EmptyArtName } from "./emptyDrawings";
import classes from "./MessageArt.module.css";
import { MISSING_DRAWINGS, type MissingArtName } from "./missingDrawings";

type MessageArtName = EmptyArtName | MissingArtName;

const DRAWINGS: Record<MessageArtName, ReactElement> = { ...EMPTY_DRAWINGS, ...MISSING_DRAWINGS };
const GRADIENTS = [
  { end: classes["lightEnd"], id: "message-light", start: classes["lightStart"] },
  { end: classes["tintEnd"], id: "message-tint", start: classes["tintStart"] },
  { end: classes["inkEnd"], id: "message-ink", start: classes["inkStart"] },
];

/**
 * Decorative drawing for a page without content, in the style of the login drawings. The motion
 * plays once, after the drawing mounts. Change its `key` to play it again.
 */
function MessageArt({ name }: { name: MessageArtName }): ReactElement {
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

export { MessageArt, type MessageArtName };
