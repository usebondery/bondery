import { detachPromise } from "@bondery/helpers/async";
import { ButtonStack, StackButton } from "@bondery/mantine-next";
import { loginEmailFormSchema } from "@bondery/schemas";
import { Stack, TextInput } from "@mantine/core";
import { schemaResolver, useForm } from "@mantine/form";
import { IconMailForward } from "@tabler/icons-react";
import { useCommonTranslations, useLoginPageTranslations } from "@/lib/i18n/generated/hooks";
import { LoginHeading } from "../LoginHeading";

type EmailStepProps = {
  initialEmail: string;
  isBusy: boolean;
  isSending: boolean;
  onBack: () => void;
  onSubmit: (email: string) => Promise<void>;
};

export function EmailStep({ initialEmail, isBusy, isSending, onBack, onSubmit }: EmailStepProps) {
  const t = useLoginPageTranslations();
  const tCommon = useCommonTranslations();
  const form = useForm({
    initialValues: { email: initialEmail },
    mode: "controlled",
    validate: schemaResolver(loginEmailFormSchema, { sync: true }),
    validateInputOnBlur: true,
  });
  const isValid = loginEmailFormSchema.safeParse(form.values).success;

  return (
    <form
      onSubmit={form.onSubmit(() => {
        const parsed = loginEmailFormSchema.safeParse(form.values);
        if (parsed.success && !isBusy) {
          detachPromise(onSubmit(parsed.data.email));
        }
      })}
    >
      <Stack gap="lg">
        <LoginHeading title={t("EmailStepTitle")}>{t("EmailStepDescription")}</LoginHeading>
        <Stack gap="sm">
          <TextInput
            {...form.getInputProps("email")}
            autoComplete="email"
            autoFocus
            data-testid="login-email"
            label={t("EmailLabel")}
            placeholder={t("EmailPlaceholder")}
            // Read-only, not disabled: the phone keyboard stays open while the link is sent.
            readOnly={isBusy}
            size="md"
            type="email"
          />
          <ButtonStack align="center">
            <StackButton
              color="branding-primary"
              data-testid="login-email-send"
              disabled={!isValid || (isBusy && !isSending)}
              icon={<IconMailForward size={20} />}
              isLoading={isSending}
              loadingLabel={t("LoadingSendLoginLink")}
              type="submit"
            >
              {t("SendLoginLink")}
            </StackButton>
            {/* Phones use the arrow next to the logo. */}
            <StackButton
              data-testid="login-email-back"
              disabled={isBusy}
              onClick={onBack}
              type="button"
              variant="subtle"
              visibleFrom="md"
            >
              {tCommon("actions.back")}
            </StackButton>
          </ButtonStack>
        </Stack>
      </Stack>
    </form>
  );
}
