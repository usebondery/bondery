import { Anchor } from "@mantine/core";
import { useBridgeTranslations } from "../../lib/i18n/generated/hooks";
import { MutedText } from "../main/setupParts";

/** How to sign in to LinkedIn in the Bridge window. `expect` adds the sign-in email. */
export function SignInNote({
  expect = false,
  onSetPassword,
}: {
  expect?: boolean;
  onSetPassword: () => void;
}) {
  const t = useBridgeTranslations();
  return (
    <MutedText size="sm">
      {t("Connect.SignInNote")}{" "}
      <Anchor component="button" inherit={true} onClick={() => onSetPassword()} type="button">
        {t("Connect.SetPassword")}
      </Anchor>
      {expect ? ` ${t("Connect.Expect")}` : null}
    </MutedText>
  );
}
