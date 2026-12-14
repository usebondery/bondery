import type { TranslateFn } from "@bondery/translations";

export function welcomeError(t: TranslateFn<"Bridge">, code: string | null, host: string): string {
  switch (code) {
    case "unreachable":
      return t("Welcome.Unreachable", { host });
    case "not_bondery":
      return t("Welcome.NotBondery", { host });
    case "server_too_old":
      return t("Welcome.ServerTooOld", { host });
    case "app_too_old":
      return t("Welcome.AppTooOld", { host });
    case "tls":
      return t("Welcome.Tls", { host });
    case "http":
      return t("Welcome.Http");
    case "denied":
      return t("Welcome.Denied");
    case "timeout":
      return t("Welcome.Timeout");
    case "browser":
      return t("Welcome.Browser");
    case "in_progress":
      return t("Welcome.InProgress");
    default:
      return t("Welcome.ExchangeFailed");
  }
}
