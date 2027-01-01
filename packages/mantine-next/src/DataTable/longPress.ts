/** How long a finger rests on a row before the press counts as a hold. */
const HOLD_MS = 500;
/** A finger is never fully still. Movement past this distance is a scroll. */
const MOVE_TOLERANCE_PX = 10;

interface PressStart {
  isTouch: boolean;
  onHold: () => void;
  x: number;
  y: number;
}

interface LongPress {
  /** The press ended or turned into a scroll. */
  cancel: () => void;
  /**
   * The browser is about to open its own menu for a held link. Returns true when the caller must
   * suppress that menu, because the hold belongs to the row.
   */
  claimContextMenu: () => boolean;
  /** Returns true once for the click that the browser sends after a hold. */
  consumeClick: () => boolean;
  move: (x: number, y: number) => void;
  start: (press: PressStart) => void;
}

/**
 * Tracks one press at a time. It holds no React state, so a render during the press changes nothing.
 *
 * Android opens the link menu at about the same moment as the timer. Whichever comes first runs
 * `onHold`, and the other one does nothing.
 */
export function createLongPress(): LongPress {
  let press: PressStart | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let isClickPending = false;

  const cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const hold = () => {
    cancel();
    isClickPending = true;
    press?.onHold();
  };

  return {
    cancel,
    claimContextMenu: () => {
      if (!press?.isTouch) {
        return false;
      }
      if (timer !== null) {
        hold();
      }
      return true;
    },
    consumeClick: () => {
      const wasPending = isClickPending;
      isClickPending = false;
      return wasPending;
    },
    move: (x, y) => {
      if (press && Math.hypot(x - press.x, y - press.y) > MOVE_TOLERANCE_PX) {
        cancel();
      }
    },
    start: (nextPress) => {
      cancel();
      isClickPending = false;
      press = nextPress;
      timer = setTimeout(hold, HOLD_MS);
    },
  };
}
