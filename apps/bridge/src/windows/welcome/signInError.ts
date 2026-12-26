import type { TranslateFn } from "@bondery/translations";

/** The two sign-in flows: the server of this build, or an address the user types. */
export type SignInFlow = "default" | "own";

export interface SignInError {
  /**
   * `field`: under the address. `toast`: the result of an attempt. `alert`: a state that stays
   * above the primary button.
   */
  place: "field" | "toast" | "alert";
  text: string;
  /** The primary button offers an update instead of a retry. */
  update: boolean;
}

/**
 * The message of a failed sign-in. The build's server is never named: its address is not
 * something the user typed or can correct.
 */
export function signInError(
  t: TranslateFn<"Bridge">,
  code: string,
  flow: SignInFlow,
  host: string,
): SignInError {
  const toast = (text: string): SignInError => ({ place: "toast", text, update: false });
  const address = (ownText: string, defaultText: string): SignInError =>
    flow === "own" ? { place: "field", text: ownText, update: false } : toast(defaultText);

  switch (code) {
    case "unreachable":
      return address(t("Welcome.Unreachable", { host }), t("Welcome.UnreachableDefault"));
    case "tls":
      return address(t("Welcome.Tls", { host }), t("Welcome.UnreachableDefault"));
    case "not_bondery":
      return address(t("Welcome.NotBondery", { host }), t("Welcome.UnreachableDefault"));
    case "server_too_old":
      return address(t("Welcome.ServerTooOld", { host }), t("Welcome.ExchangeFailed"));
    case "http":
      return address(t("Welcome.Http"), t("Welcome.ExchangeFailed"));
    case "app_too_old":
      return {
        place: "alert",
        text: t("Welcome.AppTooOld", { host: flow === "own" ? host : "Bondery" }),
        update: true,
      };
    case "denied":
      return toast(t("Welcome.Denied"));
    case "timeout":
      return toast(t("Welcome.Timeout"));
    case "in_progress":
      return toast(t("Welcome.InProgress"));
    case "browser":
      return toast(t("Welcome.Browser"));
    default:
      return toast(t("Welcome.ExchangeFailed"));
  }
}
