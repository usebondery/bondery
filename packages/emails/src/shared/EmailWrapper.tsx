import { BRAND_PRIMARY_COLOR } from "@bondery/branding";
import {
  formatLegalAddressLine,
  LEGAL_ENTITY,
  stripTrailingSlashes,
  WEBSITE_ROUTES,
} from "@bondery/helpers";
import type { ReactElement, ReactNode } from "react";
import {
  Body,
  Container,
  Font,
  Head,
  Html,
  Img,
  Link,
  Preview,
  pixelBasedPreset,
  Section,
  Tailwind,
  Text,
} from "react-email";
import {
  clipEmailPreview,
  DEFAULT_APP_URL,
  DEFAULT_WEBSITE_URL,
  defaultEmailChromeCopy,
  EMAIL_IMAGES_PATH,
  type EmailChromeCopy,
  type EmailDocumentProps,
  type EmailIconName,
} from "#shared/chrome.js";
import {
  chromeLinkStyle,
  EMAIL_CONTAINER_MAX_WIDTH,
  EMAIL_PAGE_BG,
  footerTextStyle,
  iconStyle,
} from "#shared/email-styles.js";
import { interpolateNamedLinks } from "#shared/interpolate-named-links.js";

function joinUrl(origin: string, path: string): string {
  return `${stripTrailingSlashes(origin)}${path}`;
}

/** Edges of the icon in CSS pixels. The file has twice as many. */
const ICON_SIZE = 88;

function EmailFooter({
  chrome,
  docsHref,
  manageNotificationsUrl,
  showHelp,
  supportHref,
}: {
  chrome: EmailChromeCopy;
  docsHref: string;
  manageNotificationsUrl?: string;
  showHelp: boolean;
  supportHref: string;
}) {
  return (
    <Section style={{ borderTop: "1px solid #e5e7eb", marginTop: "32px", paddingTop: "16px" }}>
      {showHelp ? (
        <Text style={footerTextStyle}>
          {interpolateNamedLinks(
            chrome.help,
            {
              documentation: { href: docsHref, label: chrome.documentation },
              support: { href: supportHref, label: chrome.support },
            },
            chromeLinkStyle,
          )}
        </Text>
      ) : (
        <Text style={footerTextStyle}>{chrome.internalNote}</Text>
      )}
      {manageNotificationsUrl ? (
        <Text style={footerTextStyle}>
          <Link href={manageNotificationsUrl} style={chromeLinkStyle}>
            {chrome.manageNotifications}
          </Link>
        </Text>
      ) : null}
    </Section>
  );
}

export function EmailWrapper({
  children,
  chrome = defaultEmailChromeCopy,
  dir = "ltr",
  icon,
  imageOrigin = DEFAULT_APP_URL,
  lang = "en",
  manageNotificationsUrl,
  preview,
  showHelp = true,
  showLegalEntity = false,
  title,
  websiteUrl = DEFAULT_WEBSITE_URL,
}: EmailDocumentProps & {
  children: ReactNode;
  /** Decorative image above the title. */
  icon: EmailIconName;
  preview: string;
}): ReactElement {
  const origin = stripTrailingSlashes(websiteUrl);
  const supportHref = joinUrl(origin, WEBSITE_ROUTES.CONTACT);
  const docsHref = joinUrl(origin, WEBSITE_ROUTES.DOCS);
  const imageUrl = (name: string) => joinUrl(imageOrigin, `${EMAIL_IMAGES_PATH}/${name}.png`);
  const clippedPreview = clipEmailPreview(preview);
  const documentTitle = title?.trim() || clippedPreview;
  const legalAddress = formatLegalAddressLine();

  return (
    <Html dir={dir} lang={lang}>
      <Head>
        <title>{documentTitle}</title>
        <Font
          fallbackFontFamily="sans-serif"
          fontFamily="Lexend"
          fontStyle="normal"
          fontWeight={400}
          webFont={{
            format: "woff2",
            url: "https://fonts.googleapis.com/css2?family=Lexend:wght@400;500;700&display=swap",
          }}
        />
      </Head>
      <Preview useTitleTag={false}>{clippedPreview}</Preview>
      <Tailwind
        config={{
          presets: [pixelBasedPreset],
          theme: {
            extend: {
              colors: {
                brand: BRAND_PRIMARY_COLOR,
              },
            },
          },
        }}
      >
        <Body style={{ backgroundColor: EMAIL_PAGE_BG, margin: 0, padding: 0 }}>
          <Container
            className="mx-auto px-9"
            style={{
              backgroundColor: EMAIL_PAGE_BG,
              maxWidth: EMAIL_CONTAINER_MAX_WIDTH,
            }}
          >
            <Section className="my-9 text-center">
              <Link
                href={origin}
                style={{ display: "inline-block", textDecoration: "none" }}
                title={chrome.logoAlt}
              >
                <Img alt={chrome.logoAlt} height={47} src={imageUrl("logotype")} width={160} />
              </Link>
            </Section>

            <Img
              alt=""
              height={ICON_SIZE}
              src={imageUrl(icon)}
              style={iconStyle}
              width={ICON_SIZE}
            />

            {children}

            <EmailFooter
              chrome={chrome}
              docsHref={docsHref}
              manageNotificationsUrl={manageNotificationsUrl}
              showHelp={showHelp}
              supportHref={supportHref}
            />

            {showLegalEntity ? (
              <>
                <Text style={{ ...footerTextStyle, margin: "16px 0 0" }}>
                  {LEGAL_ENTITY.legalName}
                </Text>
                <Text style={{ ...footerTextStyle, margin: 0 }}>{legalAddress}</Text>
              </>
            ) : null}
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
}
