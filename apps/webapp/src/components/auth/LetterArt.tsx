import classes from "./LetterArt.module.css";

type LetterArtProps = {
  /** The person caused this step, so a letter that appears open opens first. */
  isAnimated: boolean;
  isOpen: boolean;
};

const POCKET =
  "M8 46.5c0-3.3 3.7-5.2 6.4-3.3l24.2 16.9a16.5 16.5 0 0 0 18.8 0l24.2-16.9c2.7-1.9 6.4 0 6.4 3.3V68a18 18 0 0 1-18 18H26A18 18 0 0 1 8 68z";
const BODY = { height: 58, rx: 18, width: 80, x: 8, y: 28 };

/** Decorative: the envelope of the email step, which opens after the link was sent. */
export function LetterArt({ isAnimated, isOpen }: LetterArtProps) {
  return (
    <svg
      aria-hidden="true"
      className={classes["root"]}
      data-animated={isAnimated || undefined}
      data-open={isOpen || undefined}
      data-testid="letter-art"
      fill="none"
      viewBox="0 0 96 96"
    >
      <defs>
        <linearGradient
          gradientUnits="userSpaceOnUse"
          id="letter-light"
          x1="0"
          x2="0"
          y1="28"
          y2="86"
        >
          <stop stopColor="#ffffff" />
          <stop offset="1" stopColor="#faedff" />
        </linearGradient>
        <linearGradient id="letter-tint" x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="#edd9f7" />
          <stop offset="1" stopColor="#d8b1ea" />
        </linearGradient>
        <linearGradient
          gradientUnits="userSpaceOnUse"
          id="letter-back"
          x1="0"
          x2="0"
          y1="12"
          y2="58"
        >
          <stop stopColor="#c186dd" />
          <stop offset="1" stopColor="#ae62d2" />
        </linearGradient>
      </defs>
      {/* From back to front. */}
      <g className={classes["envelope"]}>
        <path
          className={classes["roof"]}
          d="M8 44c0-4.6 2.2-8.8 6-11.4l24.6-17a16.5 16.5 0 0 1 18.8 0l24.6 17c3.8 2.6 6 6.8 6 11.4v14H8z"
          fill="url(#letter-back)"
        />
        <rect {...BODY} fill="url(#letter-back)" />
        <rect {...BODY} className={classes["inside"]} fill="url(#letter-light)" />
        <g className={classes["paper"]}>
          <rect fill="#ffffff" height="58" rx="13" width="56" x="20" y="10" />
          <path className={classes["line"]} d="M33 25.5h30" pathLength={1} />
          <path className={classes["line"]} d="M33 37h18" pathLength={1} />
        </g>
        <path d={POCKET} fill="url(#letter-tint)" />
        <path className={classes["pocket"]} d={POCKET} fill="url(#letter-light)" />
        <path
          className={classes["flap"]}
          d="M13.2 34.6C16.4 30.5 21 28 26 28h44c5 0 9.6 2.5 12.8 6.6L58.2 55.2a16 16 0 0 1-20.4 0z"
          fill="url(#letter-tint)"
          stroke="url(#letter-tint)"
          strokeLinejoin="round"
          strokeWidth="2"
        />
      </g>
    </svg>
  );
}
