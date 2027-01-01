import type { CSSProperties, ReactElement, ReactNode } from "react";

type SignInArtName = "mail" | "mail-expired" | "mail-open" | "name-tag" | "shield";

/** One entry per file, so a bundler can resolve each drawing at build time. */
const SIGN_IN_ART_SRC: Record<SignInArtName, string> = {
  mail: new URL("../assets/sign-in/mail.svg", import.meta.url).href,
  "mail-expired": new URL("../assets/sign-in/mail-expired.svg", import.meta.url).href,
  "mail-open": new URL("../assets/sign-in/mail-open.svg", import.meta.url).href,
  "name-tag": new URL("../assets/sign-in/name-tag.svg", import.meta.url).href,
  shield: new URL("../assets/sign-in/shield.svg", import.meta.url).href,
};

/** The glass tile under a drawing. It is made for a primary-color background. */
const TILE_STYLE: CSSProperties = {
  background: "linear-gradient(145deg, rgb(255 255 255 / 32%), rgb(255 255 255 / 10%))",
  borderRadius: "30%",
  boxShadow:
    "inset 0 0 0 1px rgb(255 255 255 / 22%), inset 0 1.5px 0 rgb(255 255 255 / 35%), 0 14px 30px rgb(74 16 105 / 28%)",
  display: "grid",
  flexShrink: 0,
  placeItems: "center",
};

type SignInArtProps = {
  /** Takes the place of the drawing file, for a drawing that moves. */
  children?: ReactNode;
  name: SignInArtName;
  /** Edge of the square tile. The drawing fills 66% of it. */
  size: number | string;
};

/** Decorative drawing for a sign-in screen, on a glass tile. */
function SignInArt({ children, name, size }: SignInArtProps): ReactElement {
  return (
    <span style={{ ...TILE_STYLE, height: size, width: size }}>
      <span
        style={{
          filter: "drop-shadow(0 5px 8px rgb(74 16 105 / 26%))",
          height: "66%",
          width: "66%",
        }}
      >
        {children ?? (
          <img
            alt=""
            src={SIGN_IN_ART_SRC[name]}
            style={{ display: "block", height: "100%", width: "100%" }}
          />
        )}
      </span>
    </span>
  );
}

export { SignInArt, type SignInArtName, type SignInArtProps };
