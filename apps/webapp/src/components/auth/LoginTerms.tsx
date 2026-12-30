import { WEBSITE_ROUTES } from "@bondery/helpers/globals/paths";
import { AnchorLink, hrefAssert } from "@bondery/mantine-next";
import { Text } from "@mantine/core";
import { useLoginPageTranslations } from "@/lib/i18n/generated/hooks";
import { TypedTrans } from "@/lib/i18n/TypedTrans";

export function LoginTerms({ websiteUrl }: { websiteUrl: string }) {
  const t = useLoginPageTranslations();

  return (
    <Text c="dimmed" size="xs">
      <TypedTrans
        components={{
          privacyLink: (
            <AnchorLink href={hrefAssert(`${websiteUrl}${WEBSITE_ROUTES.PRIVACY}`)} size="xs">
              {null}
            </AnchorLink>
          ),
          termsLink: (
            <AnchorLink href={hrefAssert(`${websiteUrl}${WEBSITE_ROUTES.TERMS}`)} size="xs">
              {null}
            </AnchorLink>
          ),
        }}
        i18nKey="TermsText"
        t={t}
      />
    </Text>
  );
}
