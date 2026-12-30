import classes from "./UnansweredChat.module.css";

const TYPING_DOTS = ["first", "second", "third"] as const;

interface UnansweredChatProps {
  /** Our message in the chat, such as "Hi! You there?". */
  greeting: string;
  /** The receipt below it, such as "Read". */
  receipt: string;
}

/** The drawing of a missing page: our message was read, and the answer never comes. */
export function UnansweredChat({ greeting, receipt }: UnansweredChatProps) {
  return (
    <div aria-hidden className={classes["chat"]}>
      <div className={classes["sent"]}>
        <span className={classes["bubble"]}>{greeting}</span>
        <span className={classes["receipt"]}>
          <svg aria-hidden="true" height="12" viewBox="0 0 20 12" width="20">
            <path d="M1.5 6.5l4 4 8-9M9.5 9.5l1 1 8-9" />
          </svg>
          {receipt}
        </span>
      </div>
      <div className={classes["reply"]}>
        <span className={classes["face"]} />
        <span className={classes["typing"]}>
          {TYPING_DOTS.map((dot) => (
            <span className={classes["dot"]} key={dot} />
          ))}
        </span>
      </div>
    </div>
  );
}
